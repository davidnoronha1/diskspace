// Message schema. This file replaces app.proto — there is no protoc, no
// protobuf-c, and no generated code. aerogel.h includes it to declare the C
// structs and again to build their descriptors, whose offsets come from the
// compiler. The host forwards those descriptors to the browser at handshake, so
// the JS side learns the layout at runtime.
//
//   F(type, name)           scalar, str, bytes, or blob
//   M(MsgType, name)        nested message, inline
//   A(ElemType, name)       array of ElemType

// --- scanning ---

AEROGEL_MESSAGE(start_scan_request,
    F(str, path))

// The lone reply to start_scan — delivered once: when the background scan has
// covered the whole tree, or with ok = false when the path is not scannable,
// memory ran out or a newer scan replaced this one. No live progress; the UI
// reads the growing tree with get_tree_node meanwhile. Scalar-only, so it can go through fn##_complete's flat
// memcpy (see aerogel_export.h) with no ag_str()/arena involved.
AEROGEL_MESSAGE(scan_result,
    F(bool, ok)
    F(u32,  files_scanned)
    F(u32,  dirs_scanned)
    F(u64,  bytes_scanned)
    F(u32,  root_node_id))

// --- lazy tree access ---

AEROGEL_MESSAGE(get_tree_node_request,
    F(u32, node_id))

AEROGEL_MESSAGE(tree_node_child,
    F(u32,  node_id)
    F(u64,  size)
    F(str,  name)
    F(bool, is_dir)
    F(bool, is_symlink)
    F(bool, complete)
    F(bool, is_aggregate)
    F(bool, is_archive))

AEROGEL_MESSAGE(tree_node_children,
    F(bool, ok)
    F(str,  error)
    A(tree_node_child, children)
    F(u32,  total_child_count)
    F(bool, complete)) // false while the scan may still add to this folder

AEROGEL_MESSAGE(get_node_path_request,
    F(u32, node_id))

AEROGEL_MESSAGE(node_path_result,
    F(bool, ok)
    F(str,  path))

// --- OS integration hooks ---

AEROGEL_MESSAGE(path_request,
    F(str, path))

AEROGEL_MESSAGE(op_result,
    F(bool, ok)
    F(str,  error))

// result: 0 OK, 1 CANCELLED, 2 UNAVAILABLE, 3 ERROR
AEROGEL_MESSAGE(pick_folder_result,
    F(u32, result)
    F(str, path)
    F(str, error))
