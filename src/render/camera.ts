// Where the map is looked at: the center in world pixels, the zoom, and when the last gesture happened (the map snaps to a whole-pixel zoom a moment after it).
// The input code moves it and the renderer reads it.
export class Camera {
  x = 0;
  y = 0;
  zoom = 1;
  minZoom = 0.1;
  lastGesture = 0;
}
