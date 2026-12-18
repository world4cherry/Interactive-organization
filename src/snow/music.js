import {makeAudio} from '../audio.js';

// A short original music-box phrase, unlocked by the user's first gesture.
export function makeMusic(){
 const effects=makeAudio();let ctx,out,muted=false,last=-1;
 function unlock(){
   if(muted)return;
   effects.unlock();
   try{
    if(!ctx){
      ctx=new AudioContext();out=ctx.createGain();out.gain.value=.58;out.connect(ctx.destination);
    }
    if(ctx.state==='suspended')ctx.resume()?.catch(()=>{});
   }catch{}
 }
 function note(n,vol=.12,seconds=1,wait=0){
   if(!ctx||muted)return;
   const t=ctx.currentTime+wait;
   for(const [ratio,g,l] of [[1,1,1],[2.01,.29,.49],[3.98,.11,.16]]){
     const osc=ctx.createOscillator(),env=ctx.createGain();
     osc.frequency.value=440*ratio*2**((n-69)/12);
     env.gain.setValueAtTime(0,t);env.gain.linearRampToValueAtTime(vol*g,t+.009);
     env.gain.exponentialRampToValueAtTime(.00005,t+seconds*l);
     osc.connect(env);env.connect(out);osc.start(t);osc.stop(t+seconds*l+.02);
   }
 }
 const tune=[74,78,81,83,81,78,76,null,71,74,78,81,79,76,74,null,67,71,74,79,78,76,74,71,69,73,76,81,78,76,74,null];
 function beat(t){
   const step=Math.floor(t*tune.length);
   if(step===last)return;
   last=step;
   if(tune[step])note(tune[step],.11,.92);
   if(step%4===0&&step<32)note([50,57,47,54,43,50,45,50][step/4],.115,1.42);
 }
 function chord(){[74,78,81,86].forEach((n,i)=>note(n,.095,1.3,i*.075))}
 const keys={station:74,cottage:78,pine:83,deer:81,snowman:86,gift:90};
 function voice(id){if(keys[id])note(keys[id],.105,1.4)}
 function mute(value){muted=value;effects.mute(muted);if(!value)unlock();if(out)out.gain.value=value?0:.58;}
 function effect(event){effects.trigger({type:'wood',other:'wood',event,id:'snow',force:.46,frame:Math.floor(performance.now()/16)})}
 return {unlock,mute,effect,note,beat,chord,voice,rest:effects.rest,get muted(){return muted}};
}
