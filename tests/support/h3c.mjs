// Synthetic FINISH report shaped like N10 firmware 01.01.03.00. The single extruder
// is empty. Only docks 0 and 8 hold engaged PLA, and another idle tool is unreliable.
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
