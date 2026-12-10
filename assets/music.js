/* Chanukah Arcade background music.
   Small Web Audio synth + step sequencer. Every song is an original 8-bar loop
   written as eighth notes: a note name ("F#4"), "-" to hold, "." for a rest. */
(function(){
  const SONGS={
    // Maccabee Run: fast klezmer-style chase in D freygish
    run:{bpm:150,lead:'square',swing:0,drums:'chase',
      chords:['D','D','Cm','D','Gm','D','Cm','D'],
      mel:['D4 Eb4 F#4 G4 A4 - A4 -','Bb4 A4 G4 F#4 A4 - - .','G4 F#4 Eb4 D4 Eb4 F#4 G4 .','F#4 - D4 - D4 . . .',
           'D5 - C5 Bb4 A4 Bb4 C5 Bb4','A4 - F#4 G4 A4 - - .','G4 A4 Bb4 A4 G4 F#4 Eb4 F#4','D4 - - . A3 . D4 .']},
    // Latke Catch: bouncy and happy
    latke:{bpm:132,lead:'square',swing:0,drums:'pop',
      chords:['C','G','Am','F','C','G','F','C'],
      mel:['E5 . G5 . C5 D5 E5 .','D5 . B4 . G4 A4 B4 .','C5 E5 A5 G5 E5 . C5 .','F5 E5 D5 C5 A4 . . .',
           'E5 . G5 . C6 B5 A5 G5','D5 . G5 . B4 . D5 .','F5 E5 D5 E5 F5 . A5 .','G5 . E5 D5 C5 . . .']},
    // Gelt Tower: easygoing
    gelt:{bpm:112,lead:'triangle',swing:.12,drums:'soft',
      chords:['F','Dm','Bb','C','F','Am','Bb','F'],
      mel:['A4 . C5 . F5 . E5 .','D5 . F5 . A4 . . .','Bb4 . D5 . F5 E5 D5 .','C5 . E5 . G5 . . .',
           'A5 G5 F5 . C5 . F5 .','E5 . C5 . A4 . . .','Bb4 C5 D5 . G5 F5 E5 .','F5 . . . C5 . . .']},
    // Menorah Memory: a quiet pad, no tune, so the candle notes are easy to hear
    meno:{bpm:84,lead:null,swing:0,drums:null,quiet:1,
      chords:['Am','F','C','G','Am','F','G','E'],mel:[]},
    // Donut Factory: cheerful oom-pah bakery tune
    donut:{bpm:120,lead:'square',swing:.1,drums:'pop',
      chords:['G','G','C','G','D','G','D','G'],
      mel:['B4 D5 G5 D5 B4 D5 G5 .','A5 G5 F#5 G5 D5 . . .','E5 G5 C6 G5 E5 G5 C6 .','B5 A5 G5 A5 B5 . . .',
           'A5 . F#5 . D5 E5 F#5 .','G5 . B4 . D5 . G5 .','E5 F#5 G5 E5 D5 C5 B4 A4','G4 . B4 . G4 . . .']}
  };
  const NOTE={C:0,'C#':1,Db:1,D:2,'D#':3,Eb:3,E:4,F:5,'F#':6,Gb:6,G:7,'G#':8,Ab:8,A:9,'A#':10,Bb:10,B:11};
  const midi=n=>{const m=/^([A-G][#b]?)(-?\d)$/.exec(n);return m?12*(+m[2]+1)+NOTE[m[1]]:null};
  const hz=m=>440*Math.pow(2,(m-69)/12);
  function chordNotes(c){const m=/^([A-G][#b]?)(m?)(7?)$/.exec(c),r=NOTE[m[1]]+48;const n=[r,r+(m[2]?3:4),r+7];if(m[3])n.push(r+10);return n}
  function parse(song){const steps=[];song.mel.forEach(bar=>bar.trim().split(/\s+/).forEach(t=>steps.push(t)));
    const notes=[];for(let i=0;i<steps.length;i++){const t=steps[i];if(t==='.'||t==='-')continue;let len=1;while(steps[i+len]==='-')len++;notes[i]={m:midi(t),len}}
    return notes}

  let ctx=null,master=null,noise=null,timer=0,cur=null,curName=null,step=0,nextT=0,rate=1,muted=false,wanted=null;
  function init(){if(ctx)return;const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ctx=new AC();
    master=ctx.createGain();master.gain.value=0;const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=5200;master.connect(lp);lp.connect(ctx.destination);
    noise=ctx.createBuffer(1,ctx.sampleRate*.5,ctx.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
  function voice(type,f,t,dur,vol,cut){const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.value=f;
    let out=o;if(cut){const fl=ctx.createBiquadFilter();fl.type='lowpass';fl.frequency.value=cut;o.connect(fl);out=fl}
    out.connect(g);g.connect(master);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.012);g.gain.exponentialRampToValueAtTime(vol*.55,t+Math.min(.15,dur*.6));
    g.gain.setValueAtTime(vol*.55,t+dur);g.gain.exponentialRampToValueAtTime(.0005,t+dur+.08);o.start(t);o.stop(t+dur+.1)}
  function kick(t,v){const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.setValueAtTime(150,t);o.frequency.exponentialRampToValueAtTime(42,t+.13);
    g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+.16);o.connect(g);g.connect(master);o.start(t);o.stop(t+.17)}
  function hiss(t,v,freq,dur){const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=noise;f.type='highpass';f.frequency.value=freq;
    g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(f);f.connect(g);g.connect(master);s.start(t);s.stop(t+dur+.02)}
  function schedule(i,t,sd){
    const S=cur,bar=Math.floor(i/8)%8,pos=i%8,ch=chordNotes(S.chords[bar]);
    if(S.quiet){if(pos===0){ch.forEach(m=>voice('sine',hz(m+12),t,sd*7.6,.035,1800));voice('triangle',hz(ch[0]-12),t,sd*7.6,.05)}
      if(pos%2===0)voice('sine',hz(ch[(pos/2)%3]+24),t,sd*1.6,.012);return}
    const n=S.notes[i%64];
    if(S.lead&&n&&n.m)voice(S.lead,hz(n.m),t,sd*n.len*.92,S.lead==='square'?.045:.07,S.lead==='square'?2400:0);
    // oom-pah bass: root on the beat, fifth on the off-beat
    if(pos%2===0)voice('triangle',hz((pos%4===0?ch[0]:ch[2])-12),t,sd*.9,.09);
    // soft arpeggio
    voice('sawtooth',hz(ch[pos%ch.length]+12),t,sd*.7,.012,1300);
    if(pos%2===1)voice('square',hz(ch[1]+12),t,sd*.4,.008,1800);
    const D=S.drums;if(!D)return;
    if(D==='chase'){if(pos%2===0)kick(t,.22);if(pos===2||pos===6)hiss(t,.09,1400,.12);hiss(t,.025,7000,.03);if(pos%2)hiss(t+sd*.5,.018,7000,.025)}
    else if(D==='pop'){if(pos===0||pos===4)kick(t,.2);if(pos===2||pos===6)hiss(t,.07,1500,.11);hiss(t,.02,7500,.03)}
    else{if(pos===0)kick(t,.14);if(pos===4)hiss(t,.04,1800,.1);if(pos%2===0)hiss(t,.014,8000,.03)}
  }
  function tick(){if(!ctx||!cur)return;const base=60/cur.bpm/2;
    while(nextT<ctx.currentTime+.15){const sd=base/rate;schedule(step,nextT+(step%2?cur.swing*sd:0),sd);nextT+=sd;step=(step+1)%64}}
  const API={
    play(name){wanted=name;if(muted)return;init();if(!ctx)return;if(ctx.state==='suspended')ctx.resume();
      const S=SONGS[name];if(!S)return;if(curName===name&&timer)return;
      if(!S.notes)S.notes=parse(S);cur=S;curName=name;step=0;rate=1;nextT=ctx.currentTime+.08;
      master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setValueAtTime(master.gain.value,ctx.currentTime);master.gain.linearRampToValueAtTime(S.quiet?.9:.75,ctx.currentTime+.4);
      clearInterval(timer);timer=setInterval(tick,25);tick()},
    stop(){wanted=null;if(!ctx||!timer)return;clearInterval(timer);timer=0;curName=null;cur=null;
      master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setValueAtTime(master.gain.value,ctx.currentTime);master.gain.linearRampToValueAtTime(0,ctx.currentTime+.25)},
    pause(){const w=wanted;API.stop();wanted=w},
    resume(){if(wanted)API.play(wanted)},
    setRate(r){rate=Math.max(.5,Math.min(2,r))},
    setMuted(m){muted=!!m;if(muted){const w=wanted;API.stop();wanted=w}else if(wanted)API.play(wanted)}
  };
  window.ArcadeMusic=API;
})();
