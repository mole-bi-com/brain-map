"""여기에 내 정책을 쓴다.  실행: python insert_1mm.py my_policy:v2 real --log"""
import numpy as np
from insert_1mm import fk, ik, SLOT_TOP, SLOT_DEPTH

class v2:
    def __init__(self, cam_x):
        self.x = cam_x                      # 카메라가 말한 홈의 자리 [m]. 틀릴 수 있다

    def act(self, t, q):                    # t: 시간 [초], q: 엔코더가 읽은 관절 각도 셋 [rad]
        x, z, tilt = fk(q)                  # 지금 막대 끝의 자리와 기울기 (엔코더로 셈한 값)
        # ---- 아래를 고친다. 지금은 첫 정책 v1과 같다 ----
        height = 0.06 if t < 2 else max(0.060-0.02*(t-2), SLOT_TOP-SLOT_DEPTH)
        return ik(self.x, height)           # 관절 명령 각도 셋을 돌려준다
