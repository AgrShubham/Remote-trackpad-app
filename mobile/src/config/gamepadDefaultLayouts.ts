export interface ControlPos {
  x: number;
  y: number;
  scale?: number;
}

export type LayoutMap = Record<string, ControlPos>;

export function getDefaultGamepadLayout(
  preset: 'xbox' | 'combat' | 'racing' | 'basic',
  subPage: number,
  w: number,
  h: number
): LayoutMap {
  const isLand = w > h;
  const cx = w / 2;
  const cy = h / 2;

  const stickSize = isLand ? 114 : 104;
  const dpadSize = isLand ? 110 : 100;
  const abxyBtn = isLand ? 44 : 40;

  // Helper to clamp within stage bounds
  const p = (x: number, y: number, approxW = 56, approxH = 56): ControlPos => ({
    x: Math.round(Math.max(4, Math.min(w - approxW - 4, x))),
    y: Math.round(Math.max(4, Math.min(h - approxH - 4, y))),
  });

  if (preset === 'xbox') {
    const centerControls: LayoutMap = isLand
      ? {
          SELECT: p(cx - 88, cy - 22, 38, 38),
          LINK: p(cx - 38, cy - 26, 76, 68),
          START: p(cx + 50, cy - 22, 38, 38),
        }
      : {
          SELECT: p(cx - 84, 8, 38, 38),
          LINK: p(cx - 38, 4, 76, 68),
          START: p(cx + 46, 8, 38, 38),
        };

    const yDpad = isLand ? cy - dpadSize / 2 : h * 0.27;
    const yStick = h - stickSize - 10;
    const rX = w - abxyBtn * 2.5 - 12;

    if (subPage === 1) {
      // Symmetric PlayStation-style Layout
      const abxyY = h - abxyBtn * 2.5 - 10;
      const abxyCx = w - abxyBtn * 1.45 - 12;
      return {
        DPAD: p(14, 14, dpadSize, dpadSize),
        LS_CLICK: p(8, h - 48, 38, 38),
        LS_STICK: p(52, yStick, stickSize, stickSize),
        LB: p(isLand ? cx - 150 : 14, isLand ? h - 116 : h * 0.43, 46, 46),
        LT: p(isLand ? cx - 154 : 68, isLand ? h - 60 : h * 0.43, 52, 52),
        RB: p(isLand ? cx + 104 : w - 60, isLand ? h - 116 : h * 0.43, 46, 46),
        RT: p(isLand ? cx + 100 : w - 120, isLand ? h - 60 : h * 0.43, 52, 52),
        RS_STICK: p(w - stickSize - 54, 10, stickSize, stickSize),
        RS_CLICK: p(w - 46, 14, 38, 38),
        Y: p(abxyCx, abxyY, abxyBtn, abxyBtn),
        X: p(abxyCx - abxyBtn * 0.9, abxyY + abxyBtn * 0.75, abxyBtn, abxyBtn),
        B: p(abxyCx + abxyBtn * 0.9, abxyY + abxyBtn * 0.75, abxyBtn, abxyBtn),
        A: p(abxyCx, abxyY + abxyBtn * 1.5, abxyBtn, abxyBtn),
        ...centerControls,
      };
    }

    // Page 0: Classic Asymmetric Xbox Layout
    const abxyY = isLand ? cy - abxyBtn * 1.25 : h * 0.25;
    const abxyCx = w - abxyBtn * 1.5 - 14;
    return {
      LT: p(10, 8, 54, 54),
      LB: p(72, 24, 44, 44),
      DPAD: p(16, yDpad, dpadSize, dpadSize),
      LS_CLICK: p(8, h - 48, 38, 38),
      LS_STICK: p(52, yStick, stickSize, stickSize),
      RB: p(w - 120, 24, 44, 44),
      RT: p(w - 64, 8, 54, 54),
      Y: p(abxyCx, abxyY, abxyBtn, abxyBtn),
      X: p(abxyCx - abxyBtn * 0.9, abxyY + abxyBtn * 0.75, abxyBtn, abxyBtn),
      B: p(abxyCx + abxyBtn * 0.9, abxyY + abxyBtn * 0.75, abxyBtn, abxyBtn),
      A: p(abxyCx, abxyY + abxyBtn * 1.5, abxyBtn, abxyBtn),
      RS_STICK: p(Math.min(rX, w - stickSize - 52), yStick, stickSize, stickSize),
      RS_CLICK: p(w - 46, h - 48, 38, 38),
      ...centerControls,
    };
  }

  if (preset === 'combat') {
    return {
      C_MENU: p(12, 10, 48, 48),
      C_MAP: p(68, 14, 40, 40),
      C_CROUCH: p(14, isLand ? cy - 22 : h * 0.35, 42, 42),
      MOVE_STICK: p(12, h - stickSize - 12, stickSize, stickSize),
      C_BOLT: p(stickSize + 24, h - 104, 44, 44),
      C_HEAL: p(stickSize + 26, h - 52, 40, 40),
      C_X: p(w - 106, 14, 40, 40),
      C_AIM: p(w - 60, 10, 50, 50),
      C_RELOAD: p(w - 50, isLand ? 68 : h * 0.25, 40, 40),
      C_FIRE: p(w - 72, isLand ? cy - 18 : h * 0.42, 62, 62),
      C_B: p(w - 172, h - 48, 38, 38),
      C_WALK: p(w - 126, h - 56, 46, 46),
      C_SPRINT: p(w - 72, h - 70, 60, 60),
    };
  }

  if (preset === 'racing') {
    const centerControls: LayoutMap = isLand
      ? {
          SELECT: p(cx - 88, cy - 22, 38, 38),
          LINK: p(cx - 38, cy - 26, 76, 68),
          START: p(cx + 50, cy - 22, 38, 38),
        }
      : {
          SELECT: p(cx - 84, 8, 38, 38),
          LINK: p(cx - 38, 4, 76, 68),
          START: p(cx + 46, 8, 38, 38),
        };

    const leftControls: LayoutMap =
      subPage === 1
        ? {
            R_LEFT: p(10, h - 76, 64, 64),
            R_RIGHT: p(84, h - 76, 64, 64),
            R_CAM: p(158, h - 56, 44, 44),
          }
        : {
            STEER_STICK: p(12, h - stickSize - 10, stickSize, stickSize),
            R_CAM: p(stickSize + 22, h - 54, 44, 44),
          };

    return {
      LB: p(12, 10, 46, 46),
      R_NITRO: p(12, isLand ? cy - 24 : h * 0.34, 48, 48),
      ...leftControls,
      RB: p(w - 58, 10, 46, 46),
      R_HBRAKE: p(w - 64, isLand ? cy - 26 : h * 0.34, 52, 52),
      R_GUP: p(w - 190, h - 92, 38, 38),
      R_GDN: p(w - 190, h - 46, 38, 38),
      R_BRAKE: p(w - 144, h - 68, 58, 58),
      R_GAS: p(w - 80, h - 82, 72, 72),
      ...centerControls,
    };
  }

  // Preset: 'basic' (3 pages)
  if (subPage === 1) {
    // Presentation & Media Scrubbing
    const barW = Math.min(w - 28, 480);
    return {
      B_PREV: p(14, 14, 50, 50),
      B_NEXT: p(w - 64, 14, 50, 50),
      H_SCROLL: p(cx - barW / 2, cy - 24, barW, 48),
      B_VOLDN: p(14, h - 58, 46, 46),
      B_F: p(70, h - 54, 42, 42),
      B_KBD: p(cx - 24, h - 60, 48, 48),
      B_V: p(w - 112, h - 54, 42, 42),
      B_VOLUP: p(w - 60, h - 58, 46, 46),
    };
  }

  if (subPage === 2) {
    // Media + Mouse Hybrid
    const btnW = Math.max(120, Math.floor((w - 28) / 2));
    return {
      BM_P: p(14, 12, 40, 40),
      BM_L: p(w - 54, 12, 40, 40),
      BM_LEFT: p(18, cy - 27, 54, 54),
      BM_KBD: p(cx - 22, cy - 72, 44, 44),
      V_SCROLL: p(cx - 17, cy - 18, 34, 82),
      BM_RIGHT: p(w - 72, cy - 27, 54, 54),
      BM_E: p(14, h - 102, 38, 38),
      BM_M: p(w - 52, h - 102, 38, 38),
      M_LEFT: p(10, h - 54, btnW, 46),
      M_RIGHT: p(w - btnW - 10, h - 54, btnW, 46),
    };
  }

  // Basic Page 0: Full Trackpad + Scroll Pill + LCTRL/LALT + Mouse-Left/Right
  const btnW = Math.max(120, Math.floor((w - 28) / 2));
  return {
    B_KBD: p(cx - 23, cy - 74, 46, 46),
    V_SCROLL: p(cx - 17, cy - 18, 34, 82),
    LCTRL: p(14, h - 106, 44, 44),
    LALT: p(w - 58, h - 106, 44, 44),
    M_LEFT: p(10, h - 54, btnW, 46),
    M_RIGHT: p(w - btnW - 10, h - 54, btnW, 46),
  };
}

