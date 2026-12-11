# -*- coding: utf-8 -*-
"""
conveyor_build.py —— 参数化输送线建模 / 动画 / 导出（Blender 4.x）

用法：
    1) Blender 内：脚本编辑器打开后 Run Script，按 CONFIG 生成整线
    2) 无头命令行：
       blender -b -P conveyor_build.py -- --length 9 --width 0.8 --speed 1.0 --export out.glb
       blender -b -P conveyor_build.py -- --render ./frames          # 渲染转台序列 PNG
    3) 由 MCP / AI 调用 bpy 时，只改 CONFIG 或命令行参数，几何全部程序化派生

坐标约定：X = 输送方向，Y = 带宽方向，Z = 高度（Blender Z-up）
上机前请确认 Blender 版本 ≥ 4.0（EEVEE Next / glTF 导出参数按 4.x 编写）
"""

import os
import sys
import math
import argparse

import bpy

# ---------------------------------------------------------------------------
# 参数区
# ---------------------------------------------------------------------------
CONFIG = {
    "length": 6.0,          # m  输送长度
    "width": 0.6,           # m  带宽
    "height": 0.75,         # m  台面高度
    "pitch": 0.1,           # m  辊轮节距
    "roller_r": 0.035,      # m  辊轮半径
    "speed": 0.6,           # m/s 线速度
    "media": "roller",      # roller | belt | chain
    "guide": True,          # 侧向护栏
    "motor": True,          # 驱动电机
    "leg_span": 1.4,        # m  支腿间距
    "pallet_spacing": 1.5,  # m  工件间距
    "fps": 30,
    "seconds": 4.0,         # 动画循环时长
    "export_glb": "",       # 非空导出 glTF
    "render_dir": "",       # 非空渲染转台序列
}


# ---------------------------------------------------------------------------
# 工具
# ---------------------------------------------------------------------------
def purge_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.actions):
        for item in list(coll):
            if item.users == 0:
                coll.remove(item)


def make_mat(name, color, metallic=0.0, roughness=0.5):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def add_box(name, sx, sy, sz, loc, mat):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    return obj


def add_cyl(name, r, depth, loc, mat, rot=(0.0, 0.0, 0.0), verts=24):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=r, depth=depth, location=loc, rotation=rot
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    return obj


def join(objects, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = name
    return joined


# ---------------------------------------------------------------------------
# 构建
# ---------------------------------------------------------------------------
def build_conveyor(cfg):
    purge_scene()

    L = cfg["length"]
    W = cfg["width"]
    H = cfg["height"]
    R = cfg["roller_r"]
    pitch = cfg["pitch"]
    half = L / 2.0

    mat_frame = make_mat("NE_Frame", (0.055, 0.065, 0.080), metallic=0.75, roughness=0.42)
    mat_alu = make_mat("NE_Alu", (0.720, 0.760, 0.800), metallic=0.92, roughness=0.28)
    mat_steel = make_mat("NE_Steel", (0.620, 0.660, 0.700), metallic=0.96, roughness=0.18)
    mat_rubber = make_mat("NE_Rubber", (0.035, 0.040, 0.050), metallic=0.05, roughness=0.90)
    mat_accent = make_mat("NE_Accent", (0.620, 0.020, 0.020), metallic=0.30, roughness=0.40)
    mat_carton = make_mat("NE_Carton", (0.550, 0.380, 0.180), metallic=0.0, roughness=0.85)

    parts = []
    rail_y = H - 0.085

    # 侧梁：箱体 (L, 0.045, 0.13)
    for s in (-1, 1):
        z = s * (W / 2.0 + 0.028)
        parts.append(add_box("rail", L, 0.045, 0.13, (0, z, rail_y), mat_frame))
        parts.append(add_box("rail_trim", L, 0.050, 0.012, (0, z, rail_y + 0.071), mat_alu))

    # 辊轮：独立对象，便于逐辊自转（轴向 Y）
    rollers = []
    if cfg["media"] != "belt":
        count = max(2, int(L / pitch))
        start = -half + pitch / 2.0
        for i in range(count):
            x = start + i * pitch
            rollers.append(
                add_cyl("Roller_%02d" % i, R, W, (x, 0.0, H - R), mat_steel,
                        rot=(math.pi / 2.0, 0.0, 0.0), verts=20)
            )

    # 皮带 / 链条
    if cfg["media"] == "belt":
        parts.append(add_box("belt", L, W, 0.008, (0, 0, H + 0.004), mat_rubber))
    elif cfg["media"] == "chain":
        for s in (-1, 1):
            parts.append(add_box("chain", L, 0.075, 0.024,
                                 (0, s * (W / 2.0 - 0.05), H + 0.012), mat_rubber))
        parts.append(add_box("deck", L, W - 0.18, 0.012, (0, 0, H + 0.002), mat_frame))

    # 支腿
    span = max(0.6, cfg["leg_span"])
    leg_count = max(2, int(round(L / span)) + 1)
    for i in range(leg_count):
        x = -half + 0.18 + i * (L - 0.36) / max(1, leg_count - 1)
        for s in (-1, 1):
            z = s * (W / 2.0 + 0.02)
            leg_h = H - 0.15
            parts.append(add_box("leg", 0.055, 0.055, leg_h, (x, z, leg_h / 2.0), mat_frame))
            parts.append(add_cyl("foot", 0.05, 0.02, (x, z, 0.01), mat_steel, verts=16))
        parts.append(add_box("brace", 0.035, W + 0.05, 0.035, (x, 0.0, (H - 0.15) * 0.42),
                             mat_frame))

    # 护栏
    if cfg["guide"]:
        for s in (-1, 1):
            z = s * (W / 2.0 + 0.015)
            parts.append(add_box("guide", L, 0.012, 0.075, (0, z, H + 0.055), mat_alu))
            n = max(2, int(round(L / 0.9)))
            for i in range(n + 1):
                x = -half + i * L / n
                parts.append(add_box("guide_br", 0.03, 0.045, 0.05, (x, z, H + 0.02), mat_frame))

    # 驱动
    if cfg["motor"]:
        mx = -half - 0.24
        parts.append(add_box("gearbox", 0.22, 0.24, 0.24, (mx, W / 2.0 + 0.09, H - 0.12), mat_frame))
        parts.append(add_cyl("motor", 0.085, 0.26, (mx - 0.24, W / 2.0 + 0.09, H - 0.12),
                             mat_alu, rot=(0.0, math.pi / 2.0, 0.0)))
        parts.append(add_cyl("motor_cap", 0.088, 0.02, (mx - 0.38, W / 2.0 + 0.09, H - 0.12),
                             mat_accent, rot=(0.0, math.pi / 2.0, 0.0)))

    # 端板（品牌强调色）
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(add_box("end_plate", 0.05, 0.05, 0.15,
                                 (sx * (half + 0.005), sy * (W / 2.0 + 0.028), rail_y),
                                 mat_accent))

    frame = join(parts, "Conveyor_Frame")

    # 工件：托盘 + 料箱
    pallets = []
    n = max(2, int(L / cfg["pallet_spacing"]))
    for i in range(n):
        x = -half + 0.6 + i * cfg["pallet_spacing"]
        pd = min(0.5, W * 0.78)
        base = add_box("pallet_%02d" % i, 0.52, pd, 0.12, (x, 0.0, H + 0.06), mat_alu)
        hh = 0.26 + (i % 3) * 0.02
        crate = add_box("crate_%02d" % i, 0.52 * 0.78, pd * 0.72, hh,
                        (x, 0.0, H + 0.12 + hh / 2.0), mat_carton)
        pallets.append(join([base, crate], "Pallet_%02d" % i))

    return frame, rollers, pallets


# ---------------------------------------------------------------------------
# 动画
# ---------------------------------------------------------------------------
def animate(cfg, rollers, pallets):
    fps = int(cfg["fps"])
    seconds = float(cfg["seconds"])
    scene = bpy.context.scene
    scene.render.fps = fps
    last = max(2, int(fps * seconds))

    omega = cfg["speed"] / max(1e-4, cfg["roller_r"])   # rad/s

    # 辊轮自转（绕自身轴 = 局部 Z，因创建时已绕 X 旋转 90°）
    for r in rollers:
        r.rotation_mode = "XYZ"
        r.rotation_euler[2] = 0.0
        r.keyframe_insert("rotation_euler", frame=1)
        r.rotation_euler[2] = -omega * seconds
        r.keyframe_insert("rotation_euler", frame=last)

    # 工件匀速推进
    for p in pallets:
        x0 = p.location.x
        p.keyframe_insert("location", frame=1)
        p.location.x = x0 + cfg["speed"] * seconds
        p.keyframe_insert("location", frame=last)

    # 全部线性插值，便于循环播放与 glTF 导出
    for act in bpy.data.actions:
        for fc in act.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "LINEAR"

    scene.frame_start = 1
    scene.frame_end = last


# ---------------------------------------------------------------------------
# 场景 / 渲染 / 导出
# ---------------------------------------------------------------------------
def setup_studio(cfg):
    scene = bpy.context.scene
    try:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    except TypeError:
        scene.render.engine = "BLENDER_EEVEE"

    bpy.ops.object.light_add(type="AREA", location=(5, 6, 7))
    key = bpy.context.active_object
    key.data.energy = 900
    key.data.size = 6.0
    key.rotation_euler = (math.radians(50), 0.0, math.radians(40))

    bpy.ops.object.light_add(type="AREA", location=(-6, 4, -5))
    rim = bpy.context.active_object
    rim.data.energy = 500
    rim.data.size = 5.0
    rim.rotation_euler = (math.radians(60), 0.0, math.radians(-130))

    span = max(3.2, cfg["length"])
    bpy.ops.object.camera_add(location=(span * 0.55, -span * 0.72, cfg["height"] * 3.0))
    cam = bpy.context.active_object
    cam.rotation_euler = (math.radians(62), 0.0, math.radians(38))
    cam.data.lens = 60
    scene.camera = cam
    return cam


def export_glb(path):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_apply=True,
        export_animations=True,
        export_frame_range=True,
        export_yup=True,
    )
    print("[NE] glTF 导出完成:", path)


def render_turntable(outdir, cycles=120, cfg=None):
    os.makedirs(outdir, exist_ok=True)
    scene = bpy.context.scene
    cam = scene.camera

    bpy.ops.object.empty_add(type="PLAIN_AXES", location=(0, 0, cfg["height"] if cfg else 0))
    pivot = bpy.context.active_object
    pivot.name = "CamPivot"
    cam.parent = pivot
    pivot.rotation_euler[2] = 0.0
    pivot.keyframe_insert("rotation_euler", frame=1)
    pivot.rotation_euler[2] = math.radians(360)
    pivot.keyframe_insert("rotation_euler", frame=cycles)
    for fc in pivot.animation_data.action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"

    scene.frame_start = 1
    scene.frame_end = cycles
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = os.path.join(outdir, "turntable_")
    bpy.ops.render.render(animation=True)
    print("[NE] 转台序列已渲染:", outdir)


# ---------------------------------------------------------------------------
# 入口
# ---------------------------------------------------------------------------
def parse_args():
    argv = sys.argv
    argv = argv[argv.index("--") + 1:] if "--" in argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--length", type=float)
    ap.add_argument("--width", type=float)
    ap.add_argument("--speed", type=float)
    ap.add_argument("--media", choices=["roller", "belt", "chain"])
    ap.add_argument("--export", dest="export")
    ap.add_argument("--render-dir", dest="render_dir")
    return ap.parse_args(argv)


def main():
    args = parse_args()
    if args.length is not None:
        CONFIG["length"] = args.length
    if args.width is not None:
        CONFIG["width"] = args.width
    if args.speed is not None:
        CONFIG["speed"] = args.speed
    if args.media:
        CONFIG["media"] = args.media
    if args.export:
        CONFIG["export_glb"] = args.export
    if args.render_dir:
        CONFIG["render_dir"] = args.render_dir

    frame_obj, rollers, pallets = build_conveyor(CONFIG)
    animate(CONFIG, rollers, pallets)
    setup_studio(CONFIG)

    if CONFIG["export_glb"]:
        export_glb(CONFIG["export_glb"])
    if CONFIG["render_dir"]:
        render_turntable(CONFIG["render_dir"], cfg=CONFIG)

    print("[NE] 构建完成 length=%.2fm width=%.2fm speed=%.2fm/s media=%s rollers=%d pallets=%d"
          % (CONFIG["length"], CONFIG["width"], CONFIG["speed"], CONFIG["media"],
             len(rollers), len(pallets)))


if __name__ == "__main__":
    main()
