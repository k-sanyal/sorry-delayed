
export const DESK_W = 1.8;
export const DESK_D = 1.0;
export const DESK_THICKNESS = 0.04;
export const DESK_Z = 0.05;

export const MAT_W = 0.60;
export const MAT_H = 0.45;
export const MAT_THICKNESS = 0.003;

export const PAPER_W = 0.42;
export const PAPER_H = 0.297;
export const MAP_PAPER_COLOR = '#e6d3ae';
export const GRID_BLOCK_CM = 3;
export const PAPER_CURL = 0.0025;

export const BOARD_W = 1.05;
export const BOARD_H = 0.62;
export const BACK_WALL_Z = -0.47;

export const WINDOW_WALL_X = -0.95;
export const WINDOW_BOTTOM = 0.10;
export const WINDOW_TOP = 1.05;
export const WINDOW_Z_MIN = -0.55;
export const WINDOW_Z_MAX = 0.45;
export const BLIND_SLAT_SPACING = 0.032;
export const BLIND_SLAT_DEPTH = 0.024;
export const BLIND_SLAT_TILT = 0.25;
export const SUN_DISTANCE = 4;
export const SHADOW_MAP_SIZE = 4096;

export const DAY_START_HOUR = 6;
export const DAY_END_HOUR = 20;
export const DAY_LENGTH_SECONDS = 180;

export const SIM_WIDTH = 512;
export const SIM_HEIGHT = 362;
export const SIM_STEPS_PER_HOUR = 600;
export const SIM_MAX_STEPS_PER_FRAME = 120;
export const SIM_EVAPORATION_PER_HOUR = 0.75;
export const SIM_SPREAD = 0.2;
export const SIM_DRY_RESIST = 0.015;
export const SIM_DEPOSIT = 0.003;
export const SIM_EDGE_FLOW = 18;
export const SIM_PAINT_DRIFT = 0.06;

export const STORMS_MIN = 3;
export const STORMS_MAX = 6;
export const STORM_FREQUENCY = 1.2;
export const STORM_EARLIEST = 6.5;
export const STORM_LATEST = 17.5;
export const STORM_DURATION_MIN = 0.8;
export const STORM_DURATION_MAX = 2.5;
export const STORM_RADIUS_MIN_CM = 2;
export const STORM_RADIUS_MAX_CM = 4.5;
export const STORM_DROP_INTERVAL = 0.12;
export const STORM_CELL_SPEED = 0.18;
export const WIND_MIN = 0.3;
export const WIND_MAX = 1.0;

export const AIRPORTS_MIN = 4;
export const AIRPORTS_MAX = 6;
export const AIRPORT_MIN_SPACING = 0.075;
export const AIRPORT_MARGIN_U = 0.08;
export const AIRPORT_MARGIN_V = 0.12;

export const CRUISE_SPEED = 0.2;
export const WIND_GROUND_EFFECT = 0.05;
export const MIN_GROUND_SPEED_SHARE = 0.4;
export const DEPARTURE_HOURS = [7, 11, 15];
export const DEPARTURE_JITTER_HOURS = 0.66;
export const BOARDING_HOURS = 0.3;
export const LINGER_HOURS = 0.3;

export const NAV_GRID_W = 64;
export const NAV_GRID_H = 45;
export const NAV_READ_INTERVAL_STEPS = 10;
export const WET_BLOCK_THRESHOLD = 0.12;
export const MAX_GROUND_WAIT_HOURS = 1.5;
export const DELAY_THRESHOLD_HOURS = 0.25;
export const HOLD_RADIUS = 0.005;

export const DRYER_RADIUS = 0.14;
export const DRYER_WATER_LOSS = 0.06;
export const DRYER_PIGMENT_KEEP = 0.92;
export const DRYER_HEAT_SECONDS = 5;
export const DRYER_COOL_SECONDS = 7;
export const DRYER_RESTART_HEAT = 0.35;
export const DRYER_HOVER_HEIGHT = 0.05;

export const OUTCOME_INK = {
  'On Time': '#3b2fd1',
  Delayed: '#d9462b',
  Cancelled: '#1c1a17',
};
export const SLIP_PAPER = '#f3eee2';
export const POSTER_ASPECT = Math.SQRT2;
export const POSTER_ROWS = 5;
export const POSTER_FULL_DISTORTION_MINUTES = 120;
export const POSTER_TEXTURE_PX = 480;
export const POSTER_EXPORT_PX = 1600;
export const SLIP_AREA = { x0: -0.22, x1: 0.5, y0: 0.04, y1: 0.585 };
export const SLIP_MAX_W = 0.14;
export const SLIP_PIN_STAGGER_SECONDS = 0.12;

export const PIN_SCALE = 1.35;
export const PIN_THREAD_HEIGHT = 0.004;
export const THREAD_RADIUS = 0.0007;
export const PLANE_LENGTH = 0.03;
export const PLANE_ALTITUDE = 0.012;
export const PLANE_STAND_OFF = 0.008;
export const ROUTE_PICK_DISTANCE = 0.005;

export const CAMERA_FOV = 32;
export const PARALLAX_AMOUNT = 0.035;
export const CAMERA_EASE = 3.0;
export const MAX_PIXEL_RATIO = 2;

export const SEED_PARAM = 'seed';
