// Synthetic FINISH report shaped like N10 firmware 01.01.03.00. The single extruder
// is empty. Only docks 0 and 8 hold engaged PLA. Another idle tool's information is marked unreliable (bit 0).
export function freshH3c() {
  const tray = id => ({
    id: String(id), tray_type: 'PLA', tray_info_idx: 'GFA00', nozzle_temp_min: '190', nozzle_temp_max: '230',
  });
  const tool = addr => ({
    id: 16 + addr, addr_id: addr, stat: 160, snow: 8192 + addr, fila_id: 'GFA00',
    sn: 'TEST' + addr, type: 'HS01', diameter: '0.4',
  });
  return {
    connected: true, model: 'h3c', serial: '32XTEST',
    observation: {source: 'mqtt', requestedAt: Date.now(), receivedAt: Date.now()},
    raw: {
      modules: [{name: 'ota', sn: '32XTEST', product_name: 'Bambu Lab H3C'}],
      gcode_state: 'FINISH', print_error: 0, mc_print_error_code: '0', hms: [], queue_total: 0, queue_number: 0,
      ams: {
        tray_now: '255', ams_exist_bits: '2000', tray_exist_bits: '1030000000',
        ams: [{id: '32', info: '240002006', tray: [tray(0), tray(1), tray(8)], zone_info: [
          {zone_id: 0, zone_slots: [5, 7], info: '240002006', dry_time: 0},
          {zone_id: 1, zone_slots: [0, 1, 2, 3, 4, 6, 8], info: '240002006', dry_time: 0},
        ]}],
      },
      device: {
        holder: {stat: 0, job: 0, info2: 16355},
        nozzle: {state: 2101248, exist: (1 << 24) | (1 << 17) | (1 << 16), hc: 259, info: [tool(8), {...tool(1), stat: 1}, tool(0)]},
      },
    },
  };
}

// Parked dock 5 before the H3C's single-dock read. A successful read clears bit 0, which is information only.
export function unreadPetg() {
  const status = freshH3c();
  const {raw} = status;
  const rack = raw.device.nozzle;
  Object.assign(rack.info[1], {id: 20, addr_id: 4, base_type: 0, stat: 1, snow: 0xfbff, fila_id: ''});
  rack.exist = (rack.exist & ~(1 << 17)) | (1 << 20);
  rack.hc = (rack.hc & ~2) | (1 << 4);
  raw.ams_status = 0;
  Object.assign(raw.ams, {tray_exist_bits: '1110000000', tray_read_done_bits: '1110000000', tray_reading_bits: '0'});
  raw.ams.ams[0].tray[1] = {id: '4', state: 27, print_status: 0, tray_type: 'PETG', tray_info_idx: 'GFG01',
    tray_color: '77EDD780', tray_diameter: '1.75', nozzle_temp_min: '230', nozzle_temp_max: '260'};
  return status;
}

// Nine loaded docks, four of them read and engaged (160). The others report `stat`: 1 and 161 are the same hotends with
// their information marked unreliable, while bits 1-2 are a real fault (1 abnormal, 2 unknown). No bit 5 is an empty inlet.
export function nineDocks(docks = [0, 2, 4, 5, 7], stat = 1) {
  const status = freshH3c();
  const {ams, device: {nozzle}} = status.raw;
  const colours = ['000000', 'FFFFFF', 'C12E1F', 'FEC600', '0A2989', '00AE42', '8E9089', 'F55A74', '9D432C'];
  status.raw.ams_status = 0;
  Object.assign(ams, {tray_exist_bits: '1ff0000000', tray_read_done_bits: '1ff0000000', tray_reading_bits: '0'});
  ams.ams[0].tray = colours.map((colour, dock) => ({id: String(dock), state: 11, print_status: 0, tray_type: 'PLA', tray_sub_brands: 'PLA Basic',
    tray_info_idx: 'GFA00', tray_color: colour + 'FF', tray_diameter: '1.75'}));
  Object.assign(nozzle, {exist: 0x1ff0000, hc: 0x1ff, info: colours.map((_, dock) => ({
    id: 16 + dock, addr_id: dock, base_type: 0, stat: 160, snow: 8192 + dock, fila_id: 'GFA00', sn: 'TEST' + dock, type: 'HS01', diameter: '0.4',
    ...(docks.includes(dock) ? {stat, ...(stat & 32 ? {} : {snow: ((255 - dock) << 8) | 255, fila_id: ''})} : {}),
  }))});
  return status;
}

// The stock H3C rack, as a real one reports it: dock 8's hotend is a TPU285, fed by external spool 248 (snow 0xF800) rather
// than its AMS-3H slot. What base_type 1 means isn't known, so nothing should depend on it.
export function stockRack(docks = [1, 3, 5, 6, 7], change = {}) {
  const status = nineDocks(docks);
  Object.assign(status.raw.device.nozzle.info[7], {base_type: 1, stat: 1, type: 'HT01', snow: 0xf800, fila_id: '', ...change});
  return status;
}

// A real H3C lists an external spool for each dock, 255 at dock 1 down to 247 at dock 9. With no filament set, an entry
// still says 1.75 mm.
export const TPU75A = {tray_info_idx: 'GFU06', tray_type: 'TPU', tray_color: '84C4E3FF'};
export function externalSpools(set = {}) {
  return Array.from({length: 9}, (_, i) => ({id: String(247 + i), tray_diameter: '1.75', tray_info_idx: '', tray_type: '', tray_color: '00000000', ...set[247 + i]}));
}

// Fit a TPU285 hotend at a dock (0-8), beside its external spool. Unloaded, it is what a real H3C reports at dock 8. No
// report of a loaded one has been captured: `stat` 160 is how Studio 7aff212e decodes any engaged hotend.
export function fitTpu285(status, dock, {spool = TPU75A, loaded = false, ...change} = {}) {
  const {device: {nozzle}} = status.raw, tray = 255 - dock;
  const tool = {id: 16 + dock, addr_id: dock, base_type: 1, stat: loaded ? 160 : 1, snow: tray << 8, fila_id: '', sn: 'TEST' + dock, type: 'HT01', diameter: '0.4', ...change};
  nozzle.info = [...nozzle.info.filter(item => item.addr_id !== dock), tool];
  nozzle.exist |= 1 << tool.id;
  nozzle.hc |= 1 << dock;
  status.raw.vir_slot = externalSpools({[tray]: spool});
  return status;
}

// Reduced from a two-color H3C slice made with Bambu Studio 2.9.2.
export const header = `; printer_model = Bambu Lab H3C
; nozzle_diameter = 0.4
; nozzle_volume_type = Standard
; filament_type = PLA;PLA
; filament_nozzle_map = 1,0
; filament_map = 1,1
; physical_extruder_map = 0
; nozzle_temperature_initial_layer = 220,220
; fins_extrude_safe_temp = 57,57
; filament_extruder_variant = "Direct Drive Standard";"Direct Drive Standard"
; filament_self_index = 1,2
; filament_volume_map = 0,0
; extruder_type = Direct Drive
`;
export const startup = `; EXECUTABLE_BLOCK_START
M104 S0 G
M1015.5 M0.65
M620.29 P
M620.35 S0
G34 M4
G34 M6 F84000 D1
M650.1 S0
M145 P0
M104 S140 A L2
M104 I0 S140
M620.10 A0 F623.628 H0.4 T240 P220 S1
M620.10 A1 F623.628 H0.4 T240 P220 S1 V10.3938
M650.11 E1
M650.11 A57 B52
M620 S0A
T0
M621 S0A
SYNC R0 T120
G37.3
M190 D55
G37 O2 M2 T140 U140 H180 Q1
G37 J1 O2 M2 T140 U140 H180 Q1
G37.6
M650.1 A7
G37.2 R
G37.5
; MACHINE_START_GCODE_END
`;
export const job = header + startup + `G1 X20 Y20 E1
M104 I1 S220 N0 W
M620 S1A
M650.11 A57 B52
T1
M104 I0 S0 N0 C
M621 S1A
M650.1 P
M104 S0 T1
M104 S0 G
G34 M4
`;

// Studio 2.9.2.65 Nozzle Manual. Project slots and physical trays are
// intentionally in different orders. The primary preset stays at 0.4.
export const mixedProject = {
  filament_map_mode: 'Nozzle Manual', multi_nozzle_diameter_mode: '1',
  extruder_nozzle_count: ['2'], extruder_nozzle_diameter: ['0.4','0.6'],
  extruder_nozzle_volume_type: ['Standard','High Flow'],
  filament_diameter_map: ['0.4','0.6'], filament_volume_map: ['0','1'], filament_nozzle_map: ['0','1'],
};
export const mixedJob = `; filament_map_mode = Nozzle Manual
; multi_nozzle_diameter_mode = 1
; extruder_nozzle_count = 2
; extruder_nozzle_diameter = 0.4,0.6
; extruder_nozzle_volume_type = Standard,High Flow
; filament_diameter_map = 0.4;0.6
` + job.replace('filament_nozzle_map = 1,0','filament_nozzle_map = 0,1')
  .replace('filament_volume_map = 0,0','filament_volume_map = 0,1')
  .replace('Standard";"Direct Drive Standard','Standard";"Direct Drive High Flow')
  .replace('M620 S1A',`M620 S1A
M620.10 A0 F623.628 L0 H0.4 T240 P220 S1
M620.10 A1 F997.805 L0 H0.6 T240 P220 S1 V16.6301`);

// The same plate with the second filament on the 2.85 mm TPU hotend, as Studio 2.9.2.65 writes it: volume type 4, "TPU285".
export const tpuProject = {...mixedProject, extruder_nozzle_volume_type: ['Standard','TPU285'], filament_volume_map: ['0','4'],
  filament_type:['PLA','TPU'], filament_diameter:['1.75','2.85'], filament_ids:['GFA00','GFU06']};
export const tpuJob = '; filament_diameter = 1.75,2.85\n' + mixedJob.replace('Standard,High Flow','Standard,TPU285')
  .replace('filament_type = PLA;PLA','filament_type = PLA;TPU')
  .replace('filament_volume_map = 0,1','filament_volume_map = 0,4').replace('Direct Drive High Flow','Direct Drive TPU285');
