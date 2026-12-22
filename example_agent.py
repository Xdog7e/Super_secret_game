# -*- coding: utf-8 -*-
"""ตัวอย่าง agent พื้นฐาน (เวอร์ชัน "สายตาสั้น" — จงใจให้ไม่เก่ง!)

agent ตัวนี้สำรวจแบบสุ่ม แล้วจำเฉพาะ "รางวัลเฉลี่ยทันที" ของแต่ละการกระทำ
นโยบายสุดท้ายจึงเป็นแบบโลภ (greedy) — ซึ่งข้อกำหนดของเกมบังคับไว้แล้วว่า
greedy ต้องไม่ใช่คำตอบที่ดีที่สุด ดังนั้นตัวนี้แพ้แน่นอนถ้ากลุ่มคุณทำได้ดีกว่า

งานของกลุ่มคุณ: เขียน agent ที่คิดหลายขั้น (มองผลระยะยาว ไม่ใช่แค่รางวัลตรงหน้า)
จะใช้วิธีไหนก็ได้ — ออกแบบเองจากสิ่งที่เรียนในห้อง

Interface ที่ runner.py เรียกใช้ (ต้องมีครบ 3 เมธอด ชื่อห้ามเปลี่ยน):
    act(state, actions)          ช่วงฝึก: คืนการกระทำ (สำรวจได้)
    observe(state, action, reward, next_state, next_actions, done)
                                 เรียกหลังทุกก้าว (next_actions = [] เมื่อจบเกม)
    best_action(state, actions)  นโยบายสุดท้าย: คืนการกระทำที่ดีที่สุด (ห้ามสุ่ม)
"""
import random


class Agent:
    def __init__(self):
        self.total = {}   # (state, action) -> ผลรวมรางวัลทันทีที่เคยได้
        self.count = {}   # (state, action) -> จำนวนครั้งที่เคยลอง

    def act(self, state, actions):
        # สำรวจแบบสุ่มล้วน ไม่มีการวางแผนใด ๆ
        return random.choice(actions)

    def observe(self, state, action, reward, next_state, next_actions, done):
        # จำแค่รางวัลทันที — มองไม่เห็นอนาคตเลย (นี่คือจุดอ่อนสำคัญ!)
        key = (state, action)
        self.total[key] = self.total.get(key, 0.0) + reward
        self.count[key] = self.count.get(key, 0) + 1

    def best_action(self, state, actions):
        def average_reward(a):
            key = (state, a)
            if not self.count.get(key):
                return float("-inf")
            return self.total[key] / self.count[key]
        return max(actions, key=average_reward)
