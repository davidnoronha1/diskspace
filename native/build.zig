const std = @import("std");

pub fn build(b: *std.Build) void {
    const target = b.standardTargetOptions(.{});
    const optimize = b.standardOptimizeOption(.{});
    const strip = b.option(bool, "strip", "Strip debug symbols") orelse (optimize != .debug);

    const os_files: []const []const u8 = switch (target.result.os.tag) {
        .windows => &.{ "fs_scan_windows.c", "os_hooks_windows.c" },
        .macos => &.{ "fs_scan_posix.c", "os_hooks_macos.c" },
        else => &.{ "fs_scan_posix.c", "os_hooks_linux.c" },
    };

    const mod = b.createModule(.{
        .target = target,
        .optimize = optimize,
        .strip = strip,
        .link_libc = true,
    });
    mod.addIncludePath(b.path("src"));
    mod.addIncludePath(b.path("../../runtime"));
    mod.addCSourceFiles(.{
        .root = b.path("src"),
        .files = std.mem.concat(b.allocator, []const u8, &.{
            &.{ "exports.c", "scan.c", "archive_reader.c", "os_hooks.c", "platform_thread.c" },
            os_files,
        }) catch @panic("OOM"),
        .flags = &.{ "-Wall", "-Wextra", "-std=c11" },
    });

    const lib = b.addLibrary(.{
        .name = "native",
        .root_module = mod,
        .linkage = .dynamic,
    });

    const lib_dest = b.fmt("{s}native{s}", .{ target.result.libPrefix(), target.result.dynamicLibSuffix() });

    const copy_to_native = b.addUpdateSourceFiles();
    copy_to_native.addCopyFileToSource(lib.getEmittedBin(), lib_dest);
    copy_to_native.step.dependOn(&lib.step);

    const native_step = b.step("native", "Build diskspace native shared library");
    native_step.dependOn(&copy_to_native.step);

    b.default_step.dependOn(&copy_to_native.step);
}
