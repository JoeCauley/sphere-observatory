'use strict';
importScripts('world-address.js','world-topology.js','math.js','collection.js','biomes.js','world-palette.js','biome-packs.js','world.js','watershed-network.js','field-sites.js','legacy-role-adapter.js','edge-stream.js','shade-edges.js','watershed-province.js','world-geography.js','watershed-neighbourhood.js','meadow-ecology.js','packs/super-jungle/1.0.0/canopy-dress.js','packs/super-jungle/1.0.0/canopy-geometry.js','packs/super-jungle/1.0.0/stand-geometry.js','packs/super-jungle/1.0.0/grove-soil.js','packs/violet-labyrinth/1.0.0/forest.js','ground-chunks.js');
onmessage=async({data:{key,state,occurrence,district}})=>{
  try{
    const [{surveyForestWalk},{rasterStand}]=await Promise.all([import('./packs/super-jungle/1.0.0/forest-walk.mjs'),import('./grove-coverage.mjs')]);
    const tile=rasterStand(state,surveyForestWalk(state,occurrence,self,district),self);
    postMessage({key,tile},tile?[tile.rgba.buffer]:[]);
  }catch(error){postMessage({key,error:error.message});}
};
