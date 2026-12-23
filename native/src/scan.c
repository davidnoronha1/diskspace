#define _POSIX_C_SOURCE 200809L

#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <stdio.h>
#include <stdbool.h>

#include "aerogel.h"
#include "platform_fs.h"
#include "platform_thread.h"
#include "scan_internal.h"
#include "archive_reader.h"

void start_scan_complete(uint32_t token, const scan_result *value);

// The host runs one call at a time, so only start_scan and the unload hook replace this.
// The scan's own fields are shared with its thread and guarded by its lock.
static scan_state *g_scan = NULL;
static char g_path_scratch[4096]; // guarded by the current scan's lock

// ---------------------------------------------------------------------------
// Teardown
// ---------------------------------------------------------------------------

// Stops the scan's thread and frees it. Returns whether the scan was cut short, in which case
// its start_scan call has not been answered.
static bool scan_state_free(scan_state *s) {
    if (!s) return false;
    atomic_store(&s->cancelled, true);
    platform_thread_join(s->thread);
    bool unanswered = !s->answered;
    platform_mutex_destroy(&s->lock);
    free(s->nodes);
    free(s->name_arena);
    free(s->root_path);
    free(s);
    return unanswered;
}

#ifndef _WIN32
// The daemon unloads this library when the app closes, possibly in the middle of a scan. Not
// on Windows: joining a thread while a DLL unloads deadlocks on the loader lock.
__attribute__((destructor)) static void stop_scan_on_unload(void) {
    scan_state_free(g_scan);
    g_scan = NULL;
}
#endif

// ---------------------------------------------------------------------------
// Path reconstruction (caller holds s->lock)
// ---------------------------------------------------------------------------

static bool resolve_path(scan_state *s, uint32_t node_id, const char **out) {
    if (node_id == AGGREGATE_NODE_ID || node_id >= s->node_count) return false;

    if (node_id == 0) {
        *out = s->root_path;
        return true;
    }

    const char *segments[MAX_PATH_DEPTH];
    int depth = 0;
    uint32_t id = node_id;
    while (id != 0) {
        if (depth >= MAX_PATH_DEPTH) return false;
        segments[depth++] = node_name(s, id);
        id = s->nodes[id].parent;
    }

    size_t pos = 0;
    size_t root_len = strlen(s->root_path);
    if (root_len >= sizeof(g_path_scratch)) return false;
    memcpy(g_path_scratch, s->root_path, root_len);
    pos = root_len;

    bool has_trailing_slash = (root_len > 0 && s->root_path[root_len - 1] == '/');

    for (int i = depth - 1; i >= 0; i--) {
        const char *seg = segments[i];
        size_t seg_len = strlen(seg);
        if (!has_trailing_slash || pos > root_len) {
            if (pos + 1 > sizeof(g_path_scratch)) return false;
            g_path_scratch[pos++] = '/';
        }
        if (pos + seg_len + 1 > sizeof(g_path_scratch)) return false;
        memcpy(g_path_scratch + pos, seg, seg_len);
        pos += seg_len;
    }
    g_path_scratch[pos] = '\0';
    *out = g_path_scratch;
    return true;
}

// ---------------------------------------------------------------------------
// Scan thread
// ---------------------------------------------------------------------------
//
// Lists every folder below the root, however large. It runs beside the bridge calls and only
// takes the lock to add a batch of entries that it has already read from the disk, so the UI
// can show the tree while it grows and is never held up by a big folder.

#define SCAN_BATCH 256

// Marks one piece of `node_id`'s work as finished: its own listing or one of its subfolders.
// With the last piece the folder's size is final, which may finish its parent too.
static void finish_piece_locked(scan_state *s, uint32_t node_id) {
    while (--s->nodes[node_id].unfinished == 0) {
        s->nodes[node_id].flags |= NODE_FLAG_SUBTREE_DONE;
        if (node_id == 0) return;
        node_id = s->nodes[node_id].parent;
    }
}

static bool add_batch_locked(scan_state *s, uint32_t folder_id, const platform_dirent *entries, size_t count) {
    uint64_t added = 0;
    bool ok = true;

    for (size_t i = 0; i < count; i++) {
        const platform_dirent *e = &entries[i];
        bool is_archive = !e->is_dir && is_archive_filename(e->name);
        uint32_t id = node_add(s, folder_id, e->name, e->is_dir || is_archive, e->is_symlink);
        if (id == INVALID_INDEX) {
            ok = false;
            break;
        }

        scan_node *n = &s->nodes[id];
        if (!e->is_dir) {
            n->size = e->size;
            n->flags |= NODE_FLAG_SUBTREE_DONE | (is_archive ? NODE_FLAG_IS_ARCHIVE : 0);
            added += e->size;
            s->files_scanned++;
        } else {
            s->dirs_scanned++;
            if (e->dev_id != s->root_dev) {
                // Another filesystem (/proc, a mounted disk) is not part of this one's usage.
                n->flags |= NODE_FLAG_SCANNED | NODE_FLAG_SUBTREE_DONE;
            } else {
                n->unfinished = 1;
                s->nodes[folder_id].unfinished++;
            }
        }
    }

    for (uint32_t id = folder_id;; id = s->nodes[id].parent) {
        s->nodes[id].size += added;
        if (id == 0) break;
    }
    return ok;
}

// The next folder to list, from `*cursor` on. Nodes are appended as they are found, so walking
// them in order is breadth first: the top levels fill in before the deep ones.
static bool next_folder(scan_state *s, uint32_t *cursor, char *path, size_t path_size, bool *path_ok) {
    bool found = false;
    platform_mutex_lock(&s->lock);
    for (; !found && *cursor < s->node_count; (*cursor)++) {
        scan_node *n = &s->nodes[*cursor];
        if (!(n->flags & NODE_FLAG_IS_DIR) || (n->flags & (NODE_FLAG_SCANNED | NODE_FLAG_IS_ARCHIVE))) continue;
        found = true;
        n->flags |= NODE_FLAG_SCANNED;
        const char *resolved;
        *path_ok = resolve_path(s, *cursor, &resolved) && strlen(resolved) < path_size;
        if (*path_ok) strcpy(path, resolved);
    }
    platform_mutex_unlock(&s->lock);
    return found;
}

// False when memory ran out.
static bool scan_all(scan_state *s, platform_dirent *batch) {
    char path[sizeof g_path_scratch];
    uint32_t cursor = 0;
    bool ok = true, path_ok;

    while (ok && next_folder(s, &cursor, path, sizeof path, &path_ok)) {
        uint32_t folder_id = cursor - 1;
        // A folder that cannot be opened (no permission, just deleted) counts as empty.
        platform_dir *dir = path_ok ? platform_opendir(path) : NULL;
        bool more = dir != NULL;
        while (ok && more) {
            size_t count = 0;
            while (count < SCAN_BATCH && (more = platform_readdir(dir, &batch[count]))) {
                count++;
                if (atomic_load_explicit(&s->cancelled, memory_order_relaxed)) {
                    platform_closedir(dir);
                    return true;
                }
            }
            platform_mutex_lock(&s->lock);
            ok = add_batch_locked(s, folder_id, batch, count);
            platform_mutex_unlock(&s->lock);
        }
        platform_closedir(dir);
        if (atomic_load(&s->cancelled)) return true;

        if (ok) {
            platform_mutex_lock(&s->lock);
            finish_piece_locked(s, folder_id);
            platform_mutex_unlock(&s->lock);
        }
    }
    return ok;
}

static void scan_thread(void *arg) {
    scan_state *s = arg;
    platform_dirent *batch = malloc(SCAN_BATCH * sizeof *batch);
    bool ok = batch && scan_all(s, batch);
    free(batch);
    if (atomic_load(&s->cancelled)) return; // whoever cancelled answers the call

    platform_mutex_lock(&s->lock);
    scan_result result = {
        .ok = ok,
        .files_scanned = s->files_scanned,
        .dirs_scanned = s->dirs_scanned,
        .bytes_scanned = s->nodes[0].size,
        .root_node_id = 0,
    };
    platform_mutex_unlock(&s->lock);
    s->answered = true;
    start_scan_complete(s->token, &result);
}

// ---------------------------------------------------------------------------
// RPC: start_scan (answered when the whole tree has been scanned)
// ---------------------------------------------------------------------------

static bool begin_scan(const char *path, uint32_t token) {
    uint64_t root_dev;
    bool is_dir;
    if (!platform_stat_root(path, &root_dev, &is_dir)) return false;
    if (!is_dir && !is_archive_filename(path)) return false;

    scan_state *s = calloc(1, sizeof(scan_state));
    if (!s) return false;
    platform_mutex_init(&s->lock);
    s->root_dev = root_dev;
    s->token = token;
    s->root_path = strdup(path);
    if (!s->root_path || node_add(s, 0, path, true, false) == INVALID_INDEX) {
        scan_state_free(s);
        return false;
    }

    if (is_dir) {
        s->nodes[0].unfinished = 1;
    } else {
        s->nodes[0].flags |= NODE_FLAG_IS_ARCHIVE;
        scan_archive_locked(s, 0, path); // the thread then finds nothing left to list
    }

    s->thread = platform_thread_start(scan_thread, s);
    if (!s->thread) {
        scan_state_free(s);
        return false;
    }
    g_scan = s;
    return true;
}

void start_scan(const start_scan_request *input, uint32_t token) {
    if (g_scan) {
        uint32_t old_token = g_scan->token;
        bool unanswered = scan_state_free(g_scan);
        g_scan = NULL;
        if (unanswered) start_scan_complete(old_token, &(scan_result){ .ok = false });
    }

    char path[4096];
    if (!ag_read_str((const uint8_t *)input, input->path, path, sizeof path) || !path[0] || !begin_scan(path, token)) {
        start_scan_complete(token, &(scan_result){ .ok = false });
    }
}

// ---------------------------------------------------------------------------
// RPC: get_tree_node (what is known of a folder so far; reads an archive on first use)
// ---------------------------------------------------------------------------

typedef struct {
    uint64_t size;
    uint32_t id;
} child_ref;

// Largest first; the newer entry first among equals, so the order is stable between calls.
static int by_size_desc(const void *a, const void *b) {
    const child_ref *x = a, *y = b;
    if (x->size != y->size) return x->size < y->size ? 1 : -1;
    return x->id < y->id ? 1 : x->id > y->id ? -1 : 0;
}

static void emit_child(aerogel_arena *a, scan_state *s, uint32_t children_off, uint32_t index, uint32_t id) {
    // Copy the string first: it may move the arena.
    aerogel_str name = ag_str(a, node_name(s, id));
    const scan_node *n = &s->nodes[id];
    *AG_AT(a, children_off, tree_node_child, index) = (tree_node_child){
        .node_id = id,
        .name = name,
        .size = n->size,
        .is_dir = (n->flags & NODE_FLAG_IS_DIR) != 0,
        .is_symlink = (n->flags & NODE_FLAG_IS_SYMLINK) != 0,
        .complete = (n->flags & NODE_FLAG_SUBTREE_DONE) != 0,
        .is_archive = (n->flags & NODE_FLAG_IS_ARCHIVE) != 0,
    };
}

static void tree_node_error(aerogel_arena *a, tree_node_children *output, const char *message) {
    output->ok = false;
    output->error = ag_str(a, message);
}

void get_tree_node(aerogel_arena *a, const get_tree_node_request *input, tree_node_children *output) {
    scan_state *s = g_scan;
    uint32_t node_id = input->node_id & ~AGGREGATE_BIT;
    bool is_aggregate_request = (input->node_id & AGGREGATE_BIT) != 0;

    if (!s) return tree_node_error(a, output, "Invalid node id");

    platform_mutex_lock(&s->lock);
    if (node_id >= s->node_count || !(s->nodes[node_id].flags & NODE_FLAG_IS_DIR)) {
        bool exists = node_id < s->node_count;
        platform_mutex_unlock(&s->lock);
        return tree_node_error(a, output, exists ? "Node is not a directory" : "Invalid node id");
    }

    if ((s->nodes[node_id].flags & (NODE_FLAG_IS_ARCHIVE | NODE_FLAG_SCANNED)) == NODE_FLAG_IS_ARCHIVE) {
        const char *path;
        // The archive keeps its size on disk, which is what its parents add up.
        uint64_t size_on_disk = s->nodes[node_id].size;
        if (resolve_path(s, node_id, &path)) scan_archive_locked(s, node_id, path);
        if (node_id != 0) s->nodes[node_id].size = size_on_disk;
    }

    uint32_t count = 0;
    for (uint32_t c = s->nodes[node_id].first_child; c != INVALID_INDEX; c = s->nodes[c].next_sibling) count++;
    child_ref *refs = malloc((count ? count : 1) * sizeof *refs);
    if (!refs) {
        platform_mutex_unlock(&s->lock);
        return tree_node_error(a, output, "Out of memory");
    }
    uint32_t filled = 0;
    for (uint32_t c = s->nodes[node_id].first_child; c != INVALID_INDEX; c = s->nodes[c].next_sibling) {
        refs[filled++] = (child_ref){ .size = s->nodes[c].size, .id = c };
    }
    output->complete = (s->nodes[node_id].flags & NODE_FLAG_SUBTREE_DONE) != 0;
    platform_mutex_unlock(&s->lock);

    // Not under the lock, so that sorting a huge folder does not hold up the scan. Nodes are
    // never removed, so the ids stay valid.
    qsort(refs, count, sizeof *refs, by_size_desc);

    // A folder shows its largest children and one "N smaller items" entry; asking for that
    // entry returns the ones after them.
    uint32_t shown = count < MAX_CHILDREN ? count : MAX_CHILDREN;
    uint32_t first = is_aggregate_request ? shown : 0;
    uint32_t rest = count - shown;
    uint32_t emit = !is_aggregate_request ? shown : rest < MAX_AGGREGATE_CHILDREN ? rest : MAX_AGGREGATE_CHILDREN;
    bool has_aggregate = !is_aggregate_request && rest > 0;

    platform_mutex_lock(&s->lock);
    uint32_t children_off = AG_ARRAY(a, tree_node_child, emit + (has_aggregate ? 1 : 0), &output->children);
    for (uint32_t i = 0; i < emit && !a->failed; i++) emit_child(a, s, children_off, i, refs[first + i].id);

    if (has_aggregate && !a->failed) {
        uint64_t rest_size = 0;
        for (uint32_t i = shown; i < count; i++) rest_size += s->nodes[refs[i].id].size;

        char label[64];
        snprintf(label, sizeof label, "%u smaller items", rest);
        aerogel_str name = ag_str(a, label);
        if (!a->failed) {
            *AG_AT(a, children_off, tree_node_child, emit) = (tree_node_child){
                .node_id = AGGREGATE_BIT | node_id,
                .name = name,
                .size = rest_size,
                .is_dir = true,
                .complete = output->complete,
                .is_aggregate = true,
            };
        }
    }
    platform_mutex_unlock(&s->lock);
    free(refs);

    output->ok = true;
    output->error = ag_str(a, "");
    output->total_child_count = is_aggregate_request ? rest : count;
}

// ---------------------------------------------------------------------------
// RPC: get_node_path
// ---------------------------------------------------------------------------

void get_node_path(aerogel_arena *a, const get_node_path_request *input, node_path_result *output) {
    scan_state *s = g_scan;
    uint32_t raw_id = input ? input->node_id : AGGREGATE_NODE_ID;
    uint32_t node_id = (raw_id & AGGREGATE_BIT) ? (raw_id & ~AGGREGATE_BIT) : raw_id;

    if (!s) {
        output->ok = false;
        output->path = ag_str(a, "");
        return;
    }

    platform_mutex_lock(&s->lock);
    const char *path;
    if (!resolve_path(s, node_id, &path)) {
        output->ok = false;
        output->path = ag_str(a, "");
    } else {
        output->ok = true;
        output->path = ag_str(a, path);
    }
    platform_mutex_unlock(&s->lock);
}
