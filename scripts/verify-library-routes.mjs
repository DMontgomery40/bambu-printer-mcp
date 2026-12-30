#!/usr/bin/env node
/** Offline cross-repository integration exercise. From bambu-printer-mcp:
 * node scripts/verify-library-routes.mjs <built scan-to-make> <Studio CLI> <profiles root> [diameters|all] [ids|all] [standard|high_flow] [process goal]
 * Writes JSON Lines to stdout. Only local stdio, library labels and a fixed test bar.
 * No account, serial, printer connection, dispatch or heater commands.
 */
import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StdioClientTransport} from "@modelcontextprotocol/sdk/client/stdio.js";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {pathToFileURL,fileURLToPath} from "node:url";
import {randomUUID} from "node:crypto";
import JSZip from "jszip";
import {freshH3c,fitTpu285} from "../tests/support/h3c.mjs";
import {catalog} from "../dist/cad/grade-book.js";
import {validatePrinterState} from "../dist/safety/printer-state.js";
import {inspectPrintFile} from "../dist/safety/print-file.js";
import {discoverFilamentPresets} from "../dist/slicer/filament-presets.js";

import {supportedNozzle,studioFlow} from "../dist/h3c-nozzles.js";

const [app,cli,profiles,diameters,ids,mode="standard",goal]=process.argv.slice(2);
if(!app||!cli||!profiles)throw new Error("Pass the Counterpart checkout, Studio CLI and Studio profiles directory.");
if(!["high_flow","standard"].includes(mode))throw new Error("Select standard or high_flow.");
const {checkLibraryProfiles,toCustomFilamentSpec}=await import(pathToFileURL(
  path.resolve(app,"services/companion/dist/objects/filament-library.js")).href);
const studio=path.resolve(cli),profilesRoot=path.resolve(profiles);
const root=fileURLToPath(new URL("../",import.meta.url));
const tmp=await fs.mkdtemp(path.join(os.tmpdir(),"library-slice-"));
const client=new Client({name:"offline-library-slice",version:"1.0"});
const transport=new StdioClientTransport({command:process.execPath,args:[path.join(root,"dist/index.js")],
  cwd:tmp,stderr:"pipe",env:{PATH:process.env.PATH,HOME:tmp,MCP_TRANSPORT:"stdio",BAMBU_MODEL:"H3C",
    BAMBU_PRINTER_HOST:"127.0.0.1",BAMBU_PROFILES_ROOT:profilesRoot,SLICER_PATH:studio,
    TEMP_DIR:tmp,CAD_OUTPUT_DIRS:tmp,CAD_DATA_DIR:path.join(tmp,"cad")}});
transport.stderr?.on("data",()=>{});
const call=async(name,args)=>{
  const r=await client.callTool({name,arguments:args},undefined,{timeout:240000});
  if(r.isError)throw new Error(String(r.content?.[0]?.text??"Tool failed").slice(0,550));
  return r.structuredContent??JSON.parse(r.content[0].text);
};
const runner={feedCompatibility:q=>call("cad_materials",{compatibility:q})};
const stl=path.join(tmp,"section.stl");
const chosen=diameters==="all"?undefined:diameters?.split(",").map(Number);
const requested=ids==="all"?undefined:ids?.split(",");
let pass=0,total=0;
try{
  await fs.copyFile(path.join(root,"src/cad/specimens/section.stl"),stl);
  await client.connect(transport);
  const processIntent=goal?(await call("cad_materials",{process:{goals:[goal]}})).process_intent:undefined;
  if(goal&&!processIntent?.goals.includes(goal))throw new Error("Missing process plan");
  for(const diameter of [.2,.4,.6,.8]){
    if(chosen&&!chosen.includes(diameter))continue;
    const nozzleDiameter=String(diameter);
    const {presets}=discoverFilamentPresets({profilesRoot,slicerType:"bambustudio",userFilamentDirs:[],model:"h3c",nozzleDiameter});
    for(const row of catalog()){
      if(!row.nozzles_mm.includes(diameter)||(requested&&!requested.includes(row.id)))continue;
      const large=row.diameter_mm===2.85;
      if(mode==="high_flow"&&large)continue;
      const flow=large?"tpu285":mode;
      const expected=supportedNozzle(diameter,flow);
      if(!expected)continue;
      total++;
      const result={requestedFlow:flow,id:row.id,grade:row.grade,diameter,filamentDiameter:row.diameter_mm,stage:"installed"};
      try{
        const preset=presets.find(p=>p.filamentId===row.id);
        if(!preset)throw new Error("No compatible system preset");
        const {material,name=preset.displayName,vendor,filamentId}=preset;
        Object.assign(result,{basePreset:preset.id,material,stage:"menu"});
        const spool={id:randomUUID(),name,vendor,material,filamentId,source:"manual",basePreset:preset.id,colour:"#113399"};
        const [approved]=await checkLibraryProfiles(runner,[{material,filamentId}],[spool]);
        if(!approved?.compatibleLibraryIds?.includes(spool.id))throw new Error("Own library profile excluded");
        const spec=toCustomFilamentSpec(spool,approved);
        result.stage="slice";
        if(processIntent)result.goal=goal;
        const out=await call("slice_stl",{stl_path:stl,bambu_model:"h3c",slicer_type:"bambustudio",slice_plate:1,
          nozzle_diameter:nozzleDiameter,filament_nozzles:[{diameter,flow}],
          bed_type:"textured_plate",orient:false,arrange:true,use_printer_filaments:false,
          quality:"standard",strength:"standard",enable_support:false,wall_loops:2,
          ...(processIntent?{process_intent:processIntent}:{}),custom_filaments:[spec]});
        result.stage="readback";
        const z=await JSZip.loadAsync(await fs.readFile(out.path));
        const config=JSON.parse(await z.file("Metadata/project_settings.config").async("string"));
        const actual=config.filament_type[0];
        // Studio keeps multiple nozzle rows per filament in the project.
        // Check what it selected on this plate, not the first row in the table.
        const plate=await z.file("Metadata/plate_1.gcode").async("string");
        result.variant=/^;\s*filament_extruder_variant\s*=\s*(.*)$/mi.exec(plate)?.[1].trim().replace(/^"([^"]*)"$/, "$1");
        result.flowLimit=Number(/^;\s*filament_max_volumetric_speed\s*=\s*(.*)$/mi.exec(plate)?.[1]);
        result.infill=/^;\s*sparse_infill_pattern\s*=\s*(.*)$/mi.exec(plate)?.[1].trim();
        if(goal&&!out.process_plan?.verification)throw new Error("Missing selected process verification");
        if(goal==="noncrossing-infill"||goal==="gyroid-infill"){
          const pattern=goal==="gyroid-infill"?"gyroid":"zig-zag";
          if(result.infill!==pattern||out.process_plan.verification.effective.sparse_infill_pattern!==pattern)
            throw new Error("Requested core differs from project or plate");
        }
        if(result.variant!==("Direct Drive "+studioFlow(expected)))throw new Error("Unexpected filament extruder variant: "+result.variant);
        if(out.manufacturing_report?.verdict!=="pass")result.reason=out.manufacturing_report?.summary;
        if(!["advisory","pass"].includes(out.manufacturing_report?.verdict))throw new Error("Manufacturing report: "+(result.reason??"missing"));
        Object.assign(result,{actual,profile:config.filament_settings_id[0],readDiameter:config.filament_diameter[0],verdict:out.manufacturing_report?.verdict,
          layer:out.slicer_result?.layer_height,nozzle:config.nozzle_diameter[0],
          grams:out.slicer_result?.sliced_plates?.[0]?.filaments?.[0]?.main_used_g});
        if(material!==actual||Number(result.readDiameter)!==row.diameter_mm||Number(result.nozzle)!==diameter||!(result.grams>0))throw new Error("Unexpected Studio result");
        result.stage="file";
        const inspected=await inspectPrintFile(out.path,{model:"h3c",plateIndex:0,nozzleDiameters:[diameter]});
        result.stage="fixture";
        const state=freshH3c();
        const slot=state.raw.ams.ams[0].tray.find(t=>String(t.id)==="8");
        slot.tray_type=material;
        slot.tray_info_idx=filamentId;
        for(const head of state.raw.device.nozzle.info){
          head.diameter=nozzleDiameter;
          if(mode==="high_flow")head.type="HH01";
          if(head.addr_id===8)head.fila_id=filamentId;
        }
        if(large)fitTpu285(state,7,{diameter:nozzleDiameter,spool:{
          tray_type:material,tray_info_idx:filamentId,tray_diameter:"2.85",tray_color:"113399FF"
        }});
        result.flow=inspected.filamentNozzles?.[0]?.flow;
        if(result.flow!==flow)throw new Error("Unexpected nozzle after file inspection: "+result.flow);
        validatePrinterState(state,{...inspected,model:"h3c",useAMS:true,amsMapping:[large?248:36]});
        result.stage="checked";
        pass++;
      }catch(error){
        result.error=String(error.message).replaceAll(tmp,"<work>").replaceAll(profilesRoot,"<profiles>").slice(0,520);
      }
      console.log(JSON.stringify(result));
    }
  }
}finally{
  try{await client.close();}finally{await fs.rm(tmp,{recursive:true,force:true});}
}
console.error(pass+"/"+total+" through offline fixture. No hardware checked.");
if(!total||pass!==total)process.exitCode=1;


