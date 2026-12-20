import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {MusicError,musicTrack} from '../../tools/music-admin/catalog.mjs';

export function fixture(){
  const config={playlistId:randomUUID(),actorId:randomUUID(),venueId:randomUUID(),deviceIds:[randomUUID(),randomUUID()],creator:'Poeruum',
    license:{holder:'Poeruum',reference:'fixture',confirmed:true,territories:['EE'],rights:['reproduction','stream','commercial','public-performance','offline-cache'],validFrom:null,validUntil:null,offlineMaxHours:24,attributionRequired:false}};
  const oldId=randomUUID(),audioId=randomUUID();
  const row={id:oldId,version:4,status:'published',restricted_device_ids:config.deviceIds,audio_id:audioId,license:config.license,
    metadata:{title:'Praegune lugu',creator:'Poeruum',genres:['other'],moods:[],instruments:[],languages:[],bpm:null,energy:null,vocals:'unknown',explicit:false,isrc:'',attribution:''}};
  const audio={id:audioId,track_id:oldId,status:'ready',duration:180,prepared_path:`prepared/${audioId}/${'a'.repeat(64)}.m4a`,source_sha256:'a'.repeat(64)};
  const tables={playlists:[{id:config.playlistId,user_id:config.actorId,venue_id:config.venueId,updated_at:'1',name:'Poeruumi muusika',music_provider_ids:['siirus'],daily_refresh_enabled:false,weather_adaptation_enabled:false,playback_options:{shuffle:true,repeat:true},station:{trackCount:5},
    playlist:{generatedAt:'before',brief:{playlistName:'Poeruum'},tracks:[musicTrack(row,audio)],appliedSettings:{station:{playbackOptions:{shuffle:true,repeat:true}}}}}],
    playback_devices:config.deviceIds.map(id=>({id,crossfade_enabled:true,crossfade_seconds:5})),
    playback_device_music_policies:config.deviceIds.map(id=>({device_id:id,playlist_id:config.playlistId,track_ids:[oldId],announcements_enabled:true,updated_at:'1'})),
    siirus_catalog_tracks:[row],siirus_catalog_audio:[audio]};
  let version=1;
  const calls=[];
  const matches=(row,query)=>Object.entries(query).every(([key,value])=>row[key]===value.replace(/^eq\./,''));
  const copy=value=>structuredClone(value);
  const db={tables,calls,failUpload:false,verifyActor:async()=>{},
    select:async(table,query)=>copy(tables[table].filter(r=>matches(r,query))),
    update:async(table,query,patch)=>{
      calls.push({type:'update',table,patch:copy(patch)});
      const row=tables[table].find(r=>matches(r,query));if(!row)throw new MusicError('Konflikt',409);
      if(table==='playlists')for(const policy of tables.playback_device_music_policies)assert.ok(patch.playlist.tracks.every(t=>policy.track_ids.includes(t.providerTrackId)),'Policies must allow the new playlist before it is saved');
      if(table==='playback_device_music_policies')assert.ok(tables.playlists[0].playlist.tracks.every(t=>patch.track_ids.includes(t.providerTrackId)),'Policies cannot revoke a current track');
      Object.assign(row,copy(patch),{updated_at:String(++version)});return copy(row);
    },
    rpc:async(name,args)=>{
      calls.push({type:'rpc',name});let row=tables.siirus_catalog_tracks.find(t=>t.id===args.p_id||t.id===args.p_track);
      if(name==='save_siirus_catalog_track'){
        if(!args.p_id){row={id:randomUUID(),version:1,audio_id:null,restricted_device_ids:null};tables.siirus_catalog_tracks.push(row);}
        else{if(row.version!==args.p_version)return null;row.version++;}
        Object.assign(row,{metadata:copy(args.p_metadata),license:copy(args.p_license),status:args.p_status});return copy(row);
      }
      if(name==='set_siirus_catalog_track_devices'){if(row.version!==args.p_version)return false;row.restricted_device_ids=copy(args.p_devices);row.version++;return true;}
      if(name==='reserve_siirus_catalog_audio'){if(row.version!==args.p_version)return false;tables.siirus_catalog_audio.push({id:args.p_audio,track_id:row.id,status:'uploading',source_sha256:args.p_sha256,source_bytes:args.p_bytes,file_name:args.p_filename,attempts:0});row.audio_id=args.p_audio;row.version++;return true;}
      if(name==='queue_siirus_catalog_audio'){const audio=tables.siirus_catalog_audio.find(a=>a.id===args.p_audio);audio.status='queued';return null;}
      if(name==='retry_siirus_catalog_audio'){tables.siirus_catalog_audio.find(a=>a.id===row.audio_id).status='queued';return true;}
      throw Error('Unexpected RPC '+name);
    },
    upload:async(path,stream,signal)=>{if(db.failUpload)throw new MusicError('Ühendus katkes.');let bytes=0;for await(const chunk of stream){if(signal.aborted)throw Error('Cancelled');bytes+=chunk.length;}calls.push({type:'upload',bytes});},
    audio:async()=>new Response('audio',{headers:{'Content-Type':'audio/mp4'}}),
  };
  return {config,db,oldId};
}
