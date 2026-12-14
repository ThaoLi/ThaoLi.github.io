/* Genuine MiniLoop-32 inference. No evaluator, lookup table or synthetic tensors. */
const f32=Math.fround;
const norm=a=>Math.hypot(...a);
export function softmax(logits){const max=Math.max(...logits),p=Array.from(logits,v=>Math.exp(v-max)),sum=p.reduce((a,b)=>a+b,0);return Float32Array.from(p,v=>v/sum);}
export function feasibleDistribution(confidence,initial,alternatives=[1,1,1]){
 if(confidence<.25||confidence>.99)throw Error('Confidence outside [.25,.99]');
 if(confidence===.25)return [.25,.25,.25,.25];
 const weights=alternatives.map(v=>Math.max(.001,v)),sum=weights.reduce((a,b)=>a+b),equal=(1-confidence)/3,requested=weights.map(v=>(1-confidence)*v/sum);
 let blend=1;for(const v of requested)if(v>confidence)blend=Math.min(blend,(confidence-equal)/(v-equal));let j=0;
 return [0,1,2,3].map(i=>i===initial?confidence:equal+blend*(requested[j++]-equal));
}
export function tokenize({graph,start,hops,order=[0,1,2,3]}){if(graph.length!==4||hops<1||hops>6)throw Error('Invalid graph task');return [4,...order.flatMap(i=>[i,graph[i]]),5,start,5+hops,12];}
function linear(input,rows,weight,bias,outDim,inDim){const out=new Float32Array(rows*outDim);for(let r=0;r<rows;r++)for(let o=0;o<outDim;o++){let sum=bias[o];for(let k=0;k<inDim;k++)sum+=input[r*inDim+k]*weight[o*inDim+k];out[r*outDim+o]=sum;}return out;}
function layerNorm(input,rows,weight,bias,dim,eps){const out=new Float32Array(input.length);for(let r=0;r<rows;r++){let mean=0;for(let k=0;k<dim;k++)mean+=input[r*dim+k];mean/=dim;let variance=0;for(let k=0;k<dim;k++)variance+=(input[r*dim+k]-mean)**2;const scale=1/Math.sqrt(variance/dim+eps);for(let k=0;k<dim;k++)out[r*dim+k]=(input[r*dim+k]-mean)*scale*weight[k]+bias[k];}return out;}
const gelu=x=>.5*x*(1+Math.tanh(Math.sqrt(2/Math.PI)*(x+.044715*x*x*x)));
export class MiniLoopEngine {
 constructor(config,buffer){this.config=config;this.weights={};for(const [name,tensor]of Object.entries(config.tensors))this.weights[name]=new Float32Array(buffer,tensor.offset_bytes,tensor.length);if(config.parameter_count!==9700)throw Error('Unexpected architecture');}
 static async load(configUrl='./model-config.json',weightsUrl='./miniloop-weights.bin'){
  const [config,buffer]=await Promise.all([fetch(configUrl).then(r=>{if(!r.ok)throw Error('Configuration load failed');return r.json();}),fetch(weightsUrl).then(r=>{if(!r.ok)throw Error('Weight load failed');return r.arrayBuffer();})]);return new MiniLoopEngine(config,buffer);
 }
 embed(tokens){const out=new Float32Array(tokens.length*32),w=this.weights;tokens.forEach((id,t)=>{for(let d=0;d<32;d++)out[t*32+d]=w['token_embedding.weight'][id*32+d]+w['position_embedding.weight'][t*32+d];});return out;}
 block(hidden,length=13){const w=this.weights,eps=this.config.architecture.layer_norm_eps;
  const n1=layerNorm(hidden,length,w['block.ln1.weight'],w['block.ln1.bias'],32,eps);
  const qkv=linear(n1,length,w['block.qkv.weight'],w['block.qkv.bias'],96,32),attention=new Float32Array(4*length*length),context=new Float32Array(length*32);
  for(let h=0;h<4;h++)for(let t=0;t<length;t++){
   const scores=new Float32Array(t+1);for(let s=0;s<=t;s++){let v=0;for(let d=0;d<8;d++)v+=qkv[t*96+h*8+d]*qkv[s*96+32+h*8+d];scores[s]=v/Math.sqrt(8);}
   const p=softmax(scores);for(let s=0;s<=t;s++)attention[(h*length+t)*length+s]=p[s];
   for(let d=0;d<8;d++){let v=0;for(let s=0;s<=t;s++)v+=p[s]*qkv[s*96+64+h*8+d];context[t*32+h*8+d]=v;}
  }
  const attentionOutput=linear(context,length,w['block.attn_out.weight'],w['block.attn_out.bias'],32,32),residual=Float32Array.from(hidden,(v,i)=>v+attentionOutput[i]);
  const n2=layerNorm(residual,length,w['block.ln2.weight'],w['block.ln2.bias'],32,eps),pre=linear(n2,length,w['block.fc1.weight'],w['block.fc1.bias'],64,32),activation=Float32Array.from(pre,gelu),ffnOutput=linear(activation,length,w['block.fc2.weight'],w['block.fc2.bias'],32,64),proposed=Float32Array.from(residual,(v,i)=>v+ffnOutput[i]);
  return {proposed,attention,attentionOutput,ffnOutput,ffnQuery:activation.slice((length-1)*64),normalized1:n1,normalized2:n2};
 }
 readout(hidden,length=13){return linear(hidden.subarray((length-1)*32),1,this.weights['head.weight'],this.weights['head.bias'],4,32);}
 intervene(hidden,desired,length=13){const before=hidden.slice(),z=this.readout(hidden,length),difference=desired.map((p,i)=>Math.log(p)-z[i]),mean=difference.reduce((a,b)=>a+b)/4,inverse=this.weights.centered_readout_pinv,delta=new Float32Array(32);for(let d=0;d<32;d++){let value=0;for(let c=0;c<4;c++)value+=inverse[d*4+c]*(difference[c]-mean);delta[d]=value;}const changed=hidden.slice(),offset=(length-1)*32;for(let d=0;d<32;d++)changed[offset+d]=hidden[offset+d]+delta[d];const actual=softmax(this.readout(changed,length));return {hidden:changed,diagnostics:{requested:desired,actual:Array.from(actual),absoluteNorm:norm(delta),relativeNorm:norm(delta)/Math.max(norm(before.subarray(offset)),1e-12),maxError:Math.max(...actual.map((p,i)=>Math.abs(p-desired[i])))}};}
 infer(task,{loops=4,desired=null,eta=1,etas=null}={}){
  if(!Number.isInteger(loops)||loops<0||loops>16)throw Error('Use 0–16 extra loops');
  const tokens=tokenize(task),length=tokens.length,embedded=this.embed(tokens),entry=this.block(embedded,length),naturalEntry=entry.proposed.slice();let hidden=naturalEntry.slice(),intervention=null;
  if(desired){const result=this.intervene(hidden,desired,length);hidden=result.hidden;intervention=result.diagnostics;}
  const states=[],passes=[entry];
  const snapshot=()=>{const logits=this.readout(hidden,length),probabilities=softmax(logits),ranking=[0,1,2,3].sort((a,b)=>probabilities[b]-probabilities[a]);return {hidden:hidden.slice(),logits,probabilities,leader:ranking[0],ranking,margin:probabilities[ranking[0]]-probabilities[ranking[1]],entropy:-probabilities.reduce((sum,p)=>sum+(p>0?p*Math.log(p):0),0)};};states.push(snapshot());
  for(let t=0;t<loops;t++){const pass=this.block(hidden,length),multiplier=etas?.[t]??eta;if(multiplier<0||multiplier>3)throw Error('Use update size 0–3');const delta=Float32Array.from(pass.proposed,(v,i)=>v-hidden[i]),applied=multiplier===0?hidden.slice():multiplier===1?pass.proposed:Float32Array.from(hidden,(v,i)=>v+f32(multiplier*delta[i]));pass.delta=delta;pass.eta=multiplier;pass.applied=applied;hidden=applied;states.push(snapshot());passes.push(pass);}
  return {tokens,embedded,naturalEntry,states,passes,intervention,applications:loops+1};
 }
}
