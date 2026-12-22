"use client";
import {useEffect,useRef,useState} from "react";
import {PenTool,RotateCcw} from "lucide-react";

export function BitacoraSignature({
 label="Firma del responsable",
 value,
 onChange,
 disabled=false,
}:{
 label?:string;
 value:string|null;
 onChange:(dataUrl:string|null)=>void;
 disabled?:boolean;
}){
 const canvasRef=useRef<HTMLCanvasElement>(null);
 const drawing=useRef(false);
 const [hasStroke,setHasStroke]=useState(Boolean(value));

 useEffect(()=>{
  const canvas=canvasRef.current;
  if(!canvas)return;
  const ratio=window.devicePixelRatio||1;
  const width=canvas.offsetWidth||320;
  const height=canvas.offsetHeight||96;
  canvas.width=Math.round(width*ratio);
  canvas.height=Math.round(height*ratio);
  const ctx=canvas.getContext("2d");
  if(!ctx)return;
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.fillStyle="#ffffff";
  ctx.fillRect(0,0,width,height);
  if(value){
   const img=new Image();
   img.onload=()=>{
    ctx.drawImage(img,0,0,width,height);
    setHasStroke(true);
   };
   img.src=value;
  }else{
   setHasStroke(false);
  }
 },[value]);

 function point(e:React.PointerEvent<HTMLCanvasElement>){
  const canvas=canvasRef.current!;
  const rect=canvas.getBoundingClientRect();
  return {x:e.clientX-rect.left,y:e.clientY-rect.top};
 }

 function start(e:React.PointerEvent<HTMLCanvasElement>){
  if(disabled)return;
  e.preventDefault();
  const canvas=canvasRef.current;
  const ctx=canvas?.getContext("2d");
  if(!canvas||!ctx)return;
  canvas.setPointerCapture(e.pointerId);
  const {x,y}=point(e);
  ctx.strokeStyle="#111111";
  ctx.lineWidth=2.5;
  ctx.lineCap="round";
  ctx.lineJoin="round";
  ctx.beginPath();
  ctx.moveTo(x,y);
  drawing.current=true;
 }

 function move(e:React.PointerEvent<HTMLCanvasElement>){
  if(!drawing.current||disabled)return;
  e.preventDefault();
  const ctx=canvasRef.current?.getContext("2d");
  if(!ctx)return;
  const {x,y}=point(e);
  ctx.lineTo(x,y);
  ctx.stroke();
  setHasStroke(true);
 }

 function end(){
  if(!drawing.current)return;
  drawing.current=false;
  const canvas=canvasRef.current;
  if(!canvas)return;
  onChange(canvas.toDataURL("image/png"));
 }

 function clear(){
  onChange(null);
  setHasStroke(false);
 }

 return (
  <div className="bit-sign">
   <div className="bit-sign-head">
    <span><PenTool size={14}/> {label} <em>*</em></span>
    {!disabled?(
     <button type="button" className="bit-sign-clear" onClick={clear}>
      <RotateCcw size={12}/> Limpiar
     </button>
    ):null}
   </div>
   <div className="bit-sign-pad">
    <canvas
     ref={canvasRef}
     className="bit-sign-canvas"
     onPointerDown={start}
     onPointerMove={move}
     onPointerUp={end}
     onPointerLeave={end}
    />
    {!hasStroke&&!value?(
     <span className="bit-sign-hint">Firmá aquí con el dedo</span>
    ):null}
   </div>
  </div>
 );
}
