                                                                                                                                




import type { Scene3D } from './scene';

   
                                                                                      
   
export const JET_ENGINE: Scene3D = {
  v: 1,
  title: 'How a jet engine works',
  view: { azimuth: -34, elevation: 20 },
  parts: [
    { id: 'nacelle', shape: 'cylinder', axis: 'x', r: 1000, rTop: 780, h: 3300, pos: [100, 0, 0], cut: 'quarter', mat: 'metal', color: '#7f8893', inside: '#c9ced5' },
    { id: 'lip', shape: 'torus', axis: 'x', r: 985, tube: 46, pos: [-1550, 0, 0], cut: 'quarter', mat: 'metal', color: '#a6adb5', edges: false },
    { id: 'spinner', shape: 'cone', axis: 'x', r: 250, h: 380, pos: [-1420, 0, 0], rot: [0, 180, 0], mat: 'metal', color: '#d3d7dc' },
    { id: 'fan-hub', shape: 'cylinder', axis: 'x', r: 265, h: 150, pos: [-1160, 0, 0], mat: 'metal', color: '#6f7883' },
    {
      id: 'fan', shape: 'box', size: [36, 700, 300], pos: [-1160, 615, 0], rot: [0, 36, 0], mat: 'metal', color: '#8d96a1',
      repeat: { count: 26, radial: { axis: 'x', center: [-1160, 0, 0] } },
    },
    { id: 'compressor', shape: 'cylinder', axis: 'x', r: 460, h: 44, pos: [-820, 0, 0], mat: 'metal', color: '#4d5661', repeat: { count: 6, step: [140, 0, 0] } },
    {
      id: 'compressor-blades', shape: 'box', size: [26, 220, 100], pos: [-820, 560, 0], rot: [0, 28, 0], mat: 'metal', color: '#7d8691',
      repeat: { count: 16, radial: { axis: 'x', center: [-820, 0, 0] }, count2: 6, step2: [140, 0, 0] },
    },
    { id: 'combustor', shape: 'cylinder', axis: 'x', r: 520, rTop: 480, h: 620, pos: [200, 0, 0], cut: 'quarter', mat: 'metal', color: '#c8743c', inside: '#e59c5c' },
    { id: 'flame', shape: 'cylinder', axis: 'x', r: 300, rTop: 330, h: 560, pos: [200, 0, 0], hollow: true, mat: 'emissive', color: '#ff9a3c', opacity: 0.85, edges: false },
    { id: 'turbine', shape: 'cylinder', axis: 'x', r: 420, h: 70, pos: [700, 0, 0], mat: 'metal', color: '#b98a2e', repeat: { count: 2, step: [170, 0, 0] } },
    {
      id: 'turbine-blades', shape: 'box', size: [34, 190, 110], pos: [700, 515, 0], rot: [0, -30, 0], mat: 'metal', color: '#d6ab48',
      repeat: { count: 20, radial: { axis: 'x', center: [700, 0, 0] }, count2: 2, step2: [170, 0, 0] },
    },
    { id: 'shaft', shape: 'cylinder', axis: 'x', r: 70, h: 3700, pos: [180, 0, 0], mat: 'metal', color: '#dde1e6' },
    { id: 'tail-cone', shape: 'cone', axis: 'x', r: 330, h: 700, pos: [1300, 0, 0], mat: 'metal', color: '#a4acb5' },
  ],
  labels: [
    { text: 'Fan', n: 1, on: 'fan', color: 'pink', side: 'bottom' },
    { text: 'Compressor', n: 2, on: 'compressor-blades', color: 'green', side: 'bottom' },
    { text: 'Combustor', n: 3, on: 'combustor', at: [0, 380, 300], color: 'blue', side: 'top' },
    { text: 'Turbine', n: 4, on: 'turbine', at: [85, 0, 0], color: 'yellow', side: 'bottom' },
  ],
  arrows: [
    { from: [-2700, 0, 0], to: [-1750, 0, 0], color: 'air' },
    { from: [2350, 0, 0], to: [3150, 0, 0], color: 'heat' },
  ],
};

   
                                                                                                 
   
export const PI5_CAMERA: Scene3D = {
  v: 1,
  title: 'Plug a camera into a Raspberry Pi 5',
  view: { azimuth: -26, elevation: 30 },
  parts: [
    { id: 'board', shape: 'box', size: [85, 1.6, 56], pos: [0, 0.8, 0], mat: 'plastic', color: '#1b8043' },
    { id: 'soc', shape: 'box', size: [15, 1.4, 15], pos: [-10, 2.3, 1], mat: 'metal', color: '#c3c7cc' },
    { id: 'ram', shape: 'box', size: [11, 1.1, 14], pos: [-27, 2.15, 2], mat: 'plastic', color: '#1b1c20' },
    { id: 'rp1', shape: 'box', size: [9, 1, 9], pos: [12, 2.1, -6], mat: 'plastic', color: '#202226' },
    { id: 'pmic', shape: 'box', size: [6, 0.9, 6], pos: [-36, 2.05, 16], mat: 'plastic', color: '#26282c' },
    { id: 'holes', shape: 'torus', r: 2.7, tube: 0.75, pos: [-39, 1.65, -24.5], mat: 'metal', color: '#d9c27a', edges: false, repeat: { count: 2, step: [58, 0, 0], count2: 2, step2: [0, 0, 49] } },
    { id: 'caps', shape: 'box', size: [1.6, 0.9, 0.8], pos: [-2, 2.05, 12], mat: 'plastic', color: '#9b7a52', edges: false, repeat: { count: 8, step: [2.3, 0, 0], count2: 2, step2: [0, 0, 2.6] } },
    { id: 'caps-2', shape: 'box', size: [1.0, 0.7, 0.5], pos: [-20, 1.95, -12], mat: 'plastic', color: '#6d6a62', edges: false, repeat: { count: 10, step: [1.6, 0, 0], count2: 3, step2: [0, 0, 1.6] } },
    { id: 'gpio', shape: 'box', size: [51, 2.6, 5.1], pos: [-3.5, 2.9, -24.5], mat: 'plastic', color: '#141518' },
    {
      id: 'gpio-pins', shape: 'box', size: [0.64, 8.4, 0.64], pos: [-27.63, 5.8, -25.77], mat: 'metal', color: '#d6ab48', edges: false,
      repeat: { count: 20, step: [2.54, 0, 0], count2: 2, step2: [0, 0, 2.54] },
    },
    { id: 'usb', shape: 'box', size: [17.5, 15.6, 13.2], pos: [34.5, 9.4, -19], mat: 'metal', color: '#969ca3', repeat: { count: 2, step: [0, 0, 18] } },
    { id: 'usb-holes', shape: 'box', size: [0.4, 5.6, 11.2], pos: [43.3, 5.7, -19], mat: 'plastic', color: '#2a2d31', edges: false, repeat: { count: 2, step: [0, 7.4, 0], count2: 2, step2: [0, 0, 18] } },
    { id: 'usb3-tongues', shape: 'box', size: [0.6, 1.6, 9], pos: [43.4, 5.7, -1], mat: 'plastic', color: '#2f6fd6', edges: false, repeat: { count: 2, step: [0, 7.4, 0] } },
    { id: 'ethernet', shape: 'box', size: [21, 13.6, 16], pos: [33, 8.4, 17.5], mat: 'metal', color: '#969ca3' },
    { id: 'ethernet-hole', shape: 'box', size: [0.4, 9, 12], pos: [43.6, 7.6, 17.5], mat: 'plastic', color: '#1d1f22', edges: false },
    { id: 'power', shape: 'box', size: [9, 3.2, 7.4], pos: [-31.5, 3.2, 25.3], mat: 'metal', color: '#c7cbd0' },
    { id: 'hdmi', shape: 'box', size: [6.6, 3, 7.6], pos: [-16, 3.1, 25.2], mat: 'metal', color: '#c7cbd0', repeat: { count: 2, step: [13.4, 0, 0] } },
    { id: 'fpc', shape: 'box', size: [16, 2.4, 4.4], pos: [12, 2.8, 20], mat: 'plastic', color: '#e8d8ae', repeat: { count: 2, step: [0, 0, -8] } },
    { id: 'fpc-latch', shape: 'box', size: [16.4, 0.8, 1.4], pos: [12, 4.4, 21.4], mat: 'plastic', color: '#1a1b1e', edges: false, repeat: { count: 2, step: [0, 0, -8] } },
    { id: 'ribbon', shape: 'box', size: [15, 24.5, 0.3], pos: [12, 16.4, 20], mat: 'plastic', color: '#d9d4c6', from: [0, 26, 0] },
    { id: 'camera', shape: 'box', size: [25, 24, 1.2], pos: [12, 40.5, 20], mat: 'plastic', color: '#167541', from: [0, 26, 0] },
    { id: 'lens-block', shape: 'box', size: [8.5, 8.5, 4.6], pos: [0, 1.5, 2.9], parent: 'camera', mat: 'plastic', color: '#141518' },
    { id: 'lens', shape: 'cylinder', axis: 'z', r: 3.1, h: 1.6, pos: [0, 1.5, 6], parent: 'camera', mat: 'glass', color: '#2a3c52', opacity: 0.85 },
  ],
  labels: [
    { text: 'Processor', on: 'soc', color: 'pink', side: 'bottom' },
    { text: 'RAM', on: 'ram', color: 'green', side: 'top' },
    { text: 'GPIO pins', on: 'gpio', color: 'yellow', side: 'top' },
    { text: 'Power', on: 'power', color: 'blue', side: 'bottom' },
    { text: 'USB', on: 'usb', at: [0, 7.8, 0], color: 'violet', side: 'top' },
    { text: 'Camera', on: 'camera', at: [0, 4, 1], color: 'blue', side: 'top' },
    { text: '22-pin end', on: 'fpc', color: 'green', side: 'bottom' },
  ],
};

export const EXAMPLES = { jet: JET_ENGINE, pi5: PI5_CAMERA } as const;
