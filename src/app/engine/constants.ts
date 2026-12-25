/** All lengths are metres and all times are seconds. The table is a regulation nine-foot table. */
export const HALF_LENGTH = 1.27;
export const HALF_WIDTH = 0.635;
export const BALL_RADIUS = 0.028575;
export const BALL_DIAMETER = BALL_RADIUS * 2;

/** Distance from the theoretical corner to where the cushion nose stops. */
export const CORNER_CUT = 0.083;
/** Half of the side-pocket mouth. */
export const SIDE_CUT = 0.066;
export const JAW_LENGTH = 0.058;

export const HEAD_X = -HALF_LENGTH / 2;
export const FOOT_X = HALF_LENGTH / 2;

export const GRAVITY = 9.81;
export const SLIDE_FRICTION = 0.2;
export const ROLL_FRICTION = 0.0105;
export const SIDE_SPIN_DECAY = 11;
export const BALL_RESTITUTION = 0.95;
export const BALL_FRICTION = 0.03;
export const CUSHION_FRICTION = 0.18;

export const TIME_STEP = 1 / 1000;
export const MAX_SPEED = 8.6;
/** Furthest cue-tip offset, as a fraction of the ball radius. Beyond this a real tip miscues. */
export const MAX_TIP_OFFSET = 0.5;
