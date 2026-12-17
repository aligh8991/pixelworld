// Things the simulation tells the screen about so it can draw them: a person or animal dying, an arrow flying from a tower, a building collapsing, a building being struck, a ruler being crowned.
// They travel from the simulation to the screen as plain numbers, FX_STRIDE of them for each one: kind, x, y, a, b (x and y are in tiles).
// DEATH: a is the colour number of the kingdom (0 for none), b has bit 0 set for a violent death and bit 1 for an animal.
// ARROW: x and y are where it starts, a and b where it lands.
// CROWN: a is the colour number of the kingdom; x and y are where the new ruler stands.
// COLLAPSE and STRIKE: nothing more. A strike is a raider hitting a building that stays standing, for now.
export const FX = { DEATH: 0, ARROW: 1, COLLAPSE: 2, STRIKE: 3, CROWN: 4 };
export const FX_STRIDE = 5;
