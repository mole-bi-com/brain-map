"""과제 7-7 실습의 풀이. 먼저 스스로 해 본 뒤에 연다."""
import numpy as np
from insert_1mm import fk, ik, SLOT_TOP, SLOT_DEPTH

BOTTOM = SLOT_TOP-SLOT_DEPTH

class tempt:
    """유혹: 엔코더 오차를 쌓아(적분) 마찰만 이긴다. 카메라가 틀린 것은 모른다."""
    def __init__(s, cam_x): s.x, s.i = cam_x, np.zeros(3)
    def act(s, t, q):
        goal = ik(s.x, 0.06 if t < 2 else max(0.06-0.02*(t-2), BOTTOM))
        s.i = np.clip(s.i+0.04*(goal-q), -0.15, 0.15)
        return goal+s.i

class v2:
    """안쪽 4 mm를 일부러 노리고, 살짝 누른 채 바깥으로 밀다가, 빠지면 내리꽂는다."""
    offs, limit = (0.004,), False
    def __init__(s, cam_x): s.x, s.n, s.t0, s.fell = cam_x, 0, 0.0, False
    def act(s, t, q):
        x, z, _ = fk(q); u = t-s.t0; off = s.offs[s.n]
        if s.fell: return ik(x, BOTTOM-0.01)
        if u < 1.5: return ik(s.x-off, 0.055)
        if u < 3.0: return ik(s.x-off, SLOT_TOP-0.004)          # 윗면을 4 mm만큼 누른다
        if z < SLOT_TOP-0.003: s.fell = True                    # 손끝이 윗면보다 3 mm 아래: 홈에 빠졌다
        if s.limit and u > 3.0+2*off/0.004:                     # 훑을 만큼 훑었다
            if s.n+1 == len(s.offs): return ik(s.x-off, 0.055)  # 더 해 볼 것이 없으면 들고 멈춘다
            s.n, s.t0 = s.n+1, t                                # 더 안쪽에서 다시
        return ik(s.x-off+0.004*(u-3.0), SLOT_TOP-0.004)

class v3(v2):
    """정한 만큼만 밀고, 못 찾으면 들어 올려 10 mm 안쪽에서 한 번 더. 그래도 안 되면 멈춘다."""
    offs, limit = (0.004, 0.010), True

class flip(v2):
    """4절의 물음: 바깥 4 mm를 노리고 안쪽으로 끌면 어떻게 되나."""
    def act(s, t, q):
        x, z, _ = fk(q)
        if s.fell: return ik(x, BOTTOM-0.01)
        if t < 1.5: return ik(s.x+0.004, 0.055)
        if t < 3.0: return ik(s.x+0.004, SLOT_TOP-0.004)
        if z < SLOT_TOP-0.003: s.fell = True
        return ik(s.x+0.004-0.004*(t-3.0), SLOT_TOP-0.004)
