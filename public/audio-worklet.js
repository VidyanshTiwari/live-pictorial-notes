class CaptureSamples extends AudioWorkletProcessor {
  constructor(){super();this.buffer=new Float32Array(4096);this.offset=0}
  process(inputs){
    const channels=inputs[0];if(!channels?.length)return true;
    const length=channels[0].length;
    for(let i=0;i<length;i++){
      let v=0;for(const channel of channels)v+=channel[i]||0;
      this.buffer[this.offset++]=v/channels.length;
      if(this.offset===this.buffer.length){
        this.port.postMessage(this.buffer,[this.buffer.buffer]);
        this.buffer=new Float32Array(4096);this.offset=0;
      }
    }
    return true;
  }
}
registerProcessor('capture-samples',CaptureSamples);
