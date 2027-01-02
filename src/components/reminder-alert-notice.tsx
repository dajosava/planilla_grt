"use client";

import {useEffect,useState} from "react";

import Link from "next/link";
import {AlarmClock,X} from "lucide-react";
import {dateOnly,todayCR} from "@/lib/format";
import {urgencyLabel,type ReminderUrgency} from "@/lib/reminders";

export type ReminderAlertItem={
 id:string;
 title:string;
 due_on:string;
 company:string|null;
 days:number;
 urgency:ReminderUrgency;
};

function daysText(days:number){
 if(days<0)return `Venció hace ${Math.abs(days)} día${Math.abs(days)===1?"":"s"}`;
 if(days===0)return "Vence hoy";
 return `Faltan ${days} día${days===1?"":"s"}`;
}

function dismissKey(items:ReminderAlertItem[]){
 return `grt-reminder-alert:${todayCR()}:${items.map(i=>i.id).sort().join(",")}`;
}

export function useReminderAlerts(){
 const [items,setItems]=useState<ReminderAlertItem[]>([]);
 useEffect(()=>{
  let cancelled=false;
  async function load(){
   try{
    const res=await fetch("/api/admin/reminder-alerts",{cache:"no-store"});
    if(!res.ok)return;
    const json=await res.json() as {items?:ReminderAlertItem[]};
    if(!cancelled)setItems(Array.isArray(json.items)?json.items:[]);
   }catch{/* el menú sigue usable si el aviso tarda */}
  }
  void load();
  const id=setInterval(()=>{void load();},60_000);
  return()=>{cancelled=true;clearInterval(id)};
 },[]);
 return items;
}

function wasDismissed(key:string){
 if(!key||typeof window==="undefined")return false;
 try{return sessionStorage.getItem(key)==="1"}catch{return false}
}

export function ReminderAlertPopup({items}:{items:ReminderAlertItem[]}){
 const key=items.length?dismissKey(items):"";
 const [closedKey,setClosedKey]=useState("");
 const open=Boolean(key)&&closedKey!==key&&!wasDismissed(key);

 if(!open)return null;
 const shown=items.slice(0,5);
 const extra=items.length-shown.length;
 const close=()=>{
  try{sessionStorage.setItem(key,"1")}catch{/* sin almacenamiento, se cierra igual */}
  setClosedKey(key);
 };

 return (
  <div className="modal-backdrop reminder-alert-backdrop" onClick={close}>
   <div
    className="modal reminder-alert-modal"
    role="alertdialog"
    aria-modal="true"
    aria-labelledby="reminder-alert-title"
    onClick={e=>e.stopPropagation()}
   >
    <AlarmClock size={28} className="reminder-alert-icon" aria-hidden="true"/>
    <h2 id="reminder-alert-title">
     {items.length===1?"1 recordatorio está en plazo":`${items.length} recordatorios están en plazo`}
    </h2>
    <p className="muted small">Ya entraron al plazo de aviso que definiste. Revisalos para atenderlos a tiempo.</p>
    <ul className="reminder-alert-list">
     {shown.map(item=>(
      <li key={item.id} className={`is-${item.urgency}`}>
       <strong>{item.title}</strong>
       <span>
        {dateOnly(item.due_on)}
        {item.company?` · ${item.company}`:""}
        {` · ${daysText(item.days)}`}
        {` · ${urgencyLabel(item.urgency)}`}
       </span>
      </li>
     ))}
    </ul>
    {extra>0&&<p className="muted small">Y {extra} más en Recordatorios.</p>}
    <div className="modal-actions">
     <button type="button" className="secondary" onClick={close}><X size={14} aria-hidden="true"/>Entendido</button>
     <Link className="button" href="/admin/recordatorios?vista=alarmas" onClick={close}>Ver recordatorios</Link>
    </div>
   </div>
  </div>
 );
}
