"""1 mm 틈 꽂기: 규칙 코드를 쓰고, 깨뜨리고, 고친다.
필요한 것: python -m pip install mujoco numpy   (유료 API 없음, 그래픽 카드 없음)
  python insert_1mm.py v1 easy          연습판 100개
  python insert_1mm.py v1 real          마찰과 카메라 오차를 넣은 100개
  python insert_1mm.py v1 real --log    실패한 판의 기록 몇 줄
  python insert_1mm.py my_policy:v2 real   내가 쓴 my_policy.py 안의 class v2
  python insert_1mm.py v1 real --view   한 판을 눈으로 (맥에서는 python 대신 mjpython)
"""
import sys, math, argparse, importlib
import numpy as np, mujoco

# ---------- 몸과 판 (길이 m, 각도 rad, 힘 N) ----------
L1, L2, L3 = 0.116, 0.135, 0.120      # 어깨~팔꿈치, 팔꿈치~손목: SO-101 공식 모형. 손목~막대 끝: 가정
SHOULDER_Z = 0.12
SLOT_TOP, SLOT_DEPTH = 0.040, 0.020   # 홈 윗면 높이, 홈 깊이
BAR, GAP = 0.010, 0.001               # 막대 두께, 한쪽 틈
KP, KV = 20.0, 0.6                    # 관절 서보의 용수철 세기 [N·m/rad], 감쇠: 가정
STEP = 2*math.pi/4096                 # 엔코더 한 칸 = 0.088도
DT, CTRL = 0.001, 0.02                # 물리 1 ms, 제어 20 ms (50 Hz)
T_END = 15.0

WORLDS = {  # 마찰[N·m] 범위, 카메라 오차[m], 관절 영점 오차[도]
    "easy": dict(fric=(0.052, 0.052), cam=0.000, zero=0.0),
    "real": dict(fric=(0.100, 0.200), cam=0.003, zero=0.0),
    "new":  dict(fric=(0.100, 0.250), cam=0.005, zero=0.3),
}

def xml(slot_x, fric):
    w = BAR/2 + GAP; t = 0.03; h = SLOT_TOP/2
    wall = lambda s: f'<geom type="box" size="{t/2} .03 {h}" pos="{slot_x + s*(w+t/2)} 0 {h}" friction=".3" rgba=".6 .6 .6 1"/>'
    return f'''<mujoco><option timestep="{DT}" integrator="implicitfast" cone="elliptic"/>
<default><joint type="hinge" axis="0 1 0" armature="0.028" damping="0.05"/><geom contype="0" conaffinity="0" mass="0.06"/></default>
<worldbody><light pos="0 -1 1"/><camera name="side" pos=".2 -.6 .15" xyaxes="1 0 0 0 0 1"/>
<geom type="plane" size=".6 .6 .01" contype="1" conaffinity="1" rgba=".9 .9 .9 1"/>
<geom type="box" size="{w} .03 {(SLOT_TOP-SLOT_DEPTH)/2}" pos="{slot_x} 0 {(SLOT_TOP-SLOT_DEPTH)/2}" contype="1" conaffinity="1"/>
{wall(-1).replace("<geom ", '<geom contype="1" conaffinity="1" ')}{wall(1).replace("<geom ", '<geom contype="1" conaffinity="1" ')}
<body pos="0 0 {SHOULDER_Z}" gravcomp="1"><joint name="a" frictionloss="{fric[0]}"/><geom type="capsule" size=".012" fromto="0 0 0 {L1} 0 0"/>
<body pos="{L1} 0 0" gravcomp="1"><joint name="b" frictionloss="{fric[1]}"/><geom type="capsule" size=".011" fromto="0 0 0 {L2} 0 0"/>
<body pos="{L2} 0 0" gravcomp="1"><joint name="c" frictionloss="{fric[2]}"/><geom type="capsule" size=".009" fromto="0 0 0 {L3-.06} 0 0"/>
<geom name="bar" type="box" size=".03 .01 {BAR/2}" pos="{L3-.03} 0 0" contype="1" conaffinity="1" friction=".3" rgba=".9 .4 .1 1"/>
<site name="tip" pos="{L3} 0 0"/></body></body></body></worldbody>
<actuator>{"".join(f'<position joint="{j}" kp="{KP}" kv="{KV}" forcerange="-2.9 2.9"/>' for j in "abc")}</actuator></mujoco>'''

# ---------- 정책이 써도 되는 도구 ----------
def fk(q):
    """관절 각도 -> 막대 끝의 x, z 와 기울기(0이면 똑바로 아래)"""
    a, b, c = q[0], q[0]+q[1], q[0]+q[1]+q[2]
    return (L1*math.cos(a)+L2*math.cos(b)+L3*math.cos(c),
            SHOULDER_Z-L1*math.sin(a)-L2*math.sin(b)-L3*math.sin(c), c-math.pi/2)

def ik(x, z, tilt=0.0):
    """막대 끝을 (x, z)에 두는 관절 각도"""
    c = math.pi/2+tilt
    wx, wz = x-L3*math.cos(c), z+L3*math.sin(c)-SHOULDER_Z
    d = max(-1, min(1, (wx*wx+wz*wz-L1*L1-L2*L2)/(2*L1*L2)))
    b = math.acos(d); a = -math.atan2(wz, wx)-math.atan2(L2*math.sin(b), L1+L2*math.cos(b))
    return np.array([a, b, c-a-b])

# ---------- 한 판 ----------
def trial(Policy, world, seed, log=None, view=None, override=None):
    W = {**WORLDS[world], **(override or {})}; rng = np.random.default_rng(seed)
    slot = 0.21+rng.uniform(-.012, .012)
    fric = rng.uniform(*W["fric"], 3); cam = slot+rng.uniform(-W["cam"], W["cam"])
    zero = np.radians(rng.uniform(-W["zero"], W["zero"], 3))
    m = mujoco.MjModel.from_xml_string(xml(slot, fric)); d = mujoco.MjData(m)
    d.qpos[:] = ik(slot+rng.uniform(-.01, .01), 0.09); mujoco.mj_forward(m, d)
    p = Policy(cam); sid = m.site("tip").id; ok = 0
    for k in range(int(T_END/CTRL)):
        q = np.round((d.qpos+zero)/STEP)*STEP           # 엔코더가 읽는 값
        d.ctrl[:] = p.act(k*CTRL, q)-zero               # 명령도 같은 자로 잰다
        mujoco.mj_step(m, d, int(CTRL/DT))
        x, z = d.site_xpos[sid][0], d.site_xpos[sid][2]
        if log is not None and k % 25 == 0: log.append((k*CTRL, 1e3*(x-slot), 1e3*(z-SLOT_TOP)))
        if view: view(m, d)
        ok = ok+1 if z < SLOT_TOP-0.015 and abs(x-slot) < 0.004 else 0
        if ok >= 25 and log is None and not view: break  # 15 mm 넘게 0.5초 머물면 성공
    return dict(ok=ok >= 25, dx=1e3*(x-slot), depth=1e3*(SLOT_TOP-z), cam=1e3*(cam-slot), fric=fric, t=k*CTRL)

def wilson(k, n, z=1.96):
    p = k/n; c = (p+z*z/2/n)/(1+z*z/n); h = z*math.sqrt(p*(1-p)/n+z*z/4/n/n)/(1+z*z/n)
    return 100*max(0, c-h), 100*min(1, c+h)

# ---------- 첫 정책: 카메라가 말한 자리로 곧장 내려간다 ----------
class v1:
    def __init__(s, cam_x): s.x = cam_x
    def act(s, t, q):
        z = 0.06 if t < 2 else max(0.060-0.02*(t-2), SLOT_TOP-SLOT_DEPTH)
        return ik(s.x, z)

if __name__ == "__main__":
    A = argparse.ArgumentParser(); A.add_argument("policy"); A.add_argument("world", choices=WORLDS)
    A.add_argument("--first", type=int, default=0); A.add_argument("--n", type=int, default=100)
    A.add_argument("--cam", type=float, help="카메라 오차를 바꾼다 [mm]"); A.add_argument("--fric", type=float, help="마찰을 이 값으로 고정 [N·m]")
    A.add_argument("--log", action="store_true"); A.add_argument("--view", action="store_true"); a = A.parse_args()
    if a.policy == "v1": P = v1
    else:  # 예: my_policy:v2 는 my_policy.py 안의 class v2
        f, _, c = a.policy.partition(":"); P = getattr(importlib.import_module(f), c or "Policy")
    O = {}
    if a.cam is not None: O["cam"] = a.cam/1e3
    if a.fric is not None: O["fric"] = (a.fric, a.fric)
    if a.view:
        import mujoco.viewer, time
        h = []
        def show(m, d):
            if not h: h.append(mujoco.viewer.launch_passive(m, d))
            h[0].sync(); time.sleep(CTRL)
        r = trial(P, a.world, a.first, view=show, override=O); h[0].close(); time.sleep(0.5)
        print(f"{'성공' if r['ok'] else '실패'}: 카메라 오차 {r['cam']:+.1f} mm, 끝난 자리 옆으로 {r['dx']:+.1f} mm, 들어간 깊이 {r['depth']:+.1f} mm"); sys.exit()
    R = [trial(P, a.world, a.first+i, override=O) for i in range(a.n)]
    k = sum(r["ok"] for r in R); lo, hi = wilson(k, a.n)
    print(f"{a.policy} / {a.world} / 씨앗 {a.first}~{a.first+a.n-1}: {k}/{a.n} 성공 (95% 구간 {lo:.0f}~{hi:.0f}%)")
    if a.log:
        for i, r in list((i, r) for i, r in enumerate(R) if not r["ok"])[:6]:
            print(f"  실패 씨앗 {a.first+i}: 카메라 오차 {r['cam']:+.1f} mm, 끝난 자리 옆으로 {r['dx']:+.1f} mm, 들어간 깊이 {r['depth']:+.1f} mm, 마찰 {np.round(r['fric'],2)}")
