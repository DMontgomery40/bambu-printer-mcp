import assert from "node:assert/strict";
import {test} from "node:test";
import {rm, writeFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import JSZip from "jszip";
import {trackedMkdtemp} from "./support/temp.mjs";
import {inspectSlicedPlate} from "../dist/counterpart/sliced-plate.js";
import {proposeFilaments} from "../dist/counterpart/filaments.js";

const trays = [254,255].map((slot,i) => ({slot, label: i ? "Right external" : "Left external", feed:"external",
  name:"PLA", colour:i ? "#000000" : "#FFFFFF", material:"PLA", filamentId:"GFL99", sliceable:false}));
const filaments = [{index:1,colour:"#000000"},{index:2,colour:"#FFFFFF"}];
const correct = [{index:1,slot:254},{index:2,slot:255}];

async function plate(t, header) {
  const root = await trackedMkdtemp(join(tmpdir(),"dual-external-"));
  t.after(() => rm(root,{recursive:true,force:true}));
  const path = join(root,"dual.gcode.3mf");
  const zip = new JSZip();
  zip.file("3D/3dmodel.model", '<model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources/><build/></model>');
  zip.file("Metadata/plate_1.gcode", header + "; printer_model = Bambu Lab H2D\n; nozzle_diameter = 0.4;0.4\n; filament_type = PLA;PLA\n; curr_bed_type = Textured PEI Plate\n; filament_colour = #000000;#FFFFFF\nG1 X0 Y0\n");
  zip.file("Metadata/plate_1.json", JSON.stringify({filament_ids:[0,1]}));
  await writeFile(path, await zip.generateAsync({type:"nodebuffer"}));
  const answer = await inspectSlicedPlate({path,plateIndex:0},"h2d",new Map());
  assert.equal(answer.issue,undefined);
  return answer;
}

test("a sliced dual-nozzle plate picks the holder that feeds each nozzle, including painted slots", async t => {
  const slicedPlate = await plate(t,"; filament_map = 2,1\n; physical_extruder_map = 0,1\n");
  const args = {trays, filaments, sliced:true, slicedPlate};
  for (const chosen of [undefined,correct]) {
    const answer = proposeFilaments({...args,chosen});
    assert.deepEqual(answer.problems,[]);
    assert.deepEqual(answer.mapping,correct);
  }
  const wrong = proposeFilaments({...args,chosen:[{index:1,slot:255},{index:2,slot:254}]});
  assert.equal(wrong.mapping,undefined);
  assert.deepEqual(wrong.problems.map(p=>p.code),["nozzle-mismatch","nozzle-mismatch"]);
  const painted = proposeFilaments({...args,filaments:filaments.slice(0,1),painted:filaments.slice(1),chosen:correct.slice(0,1)});
  assert.deepEqual(painted.mapping,correct);
});

test("a sliced dual-nozzle plate with no physical bindings still has a usable AMS choice", async t => {
  const slicedPlate = await plate(t,"");
  const ams = {...trays[0],feed:"ams",label:"A1",slot:0};
  const answer = proposeFilaments({trays:[ams,...trays],filaments,sliced:true,slicedPlate});
  assert.deepEqual(answer.unavailable.map(s=>s.slot),[254,255]);
  assert.deepEqual(answer.mapping.map(row=>row.slot),[0,0]);
});
