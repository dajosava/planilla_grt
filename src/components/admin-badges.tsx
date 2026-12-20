"use client";

import {createContext,useContext,useEffect,useState,type ReactNode} from "react";

export type AdminBadges={
 late:number;
 incidents:number;
 reminders:number;
 ot:number;
 attendance:number;
};

const EMPTY:AdminBadges={late:0,incidents:0,reminders:0,ot:0,attendance:0};

const AdminBadgesContext=createContext<AdminBadges>(EMPTY);

export function AdminBadgesProvider({
 badges,
 children,
}:{
 badges:AdminBadges;
 children:ReactNode;
}){
 const [current,setCurrent]=useState(badges);
 useEffect(()=>{
  let cancelled=false;
  async function load(){
   try{
    const res=await fetch("/api/admin/badges",{cache:"no-store"});
    if(!res.ok)return;
    const json=await res.json() as Partial<AdminBadges>;
    if(cancelled)return;
    setCurrent({
     late:Number(json.late??0),
     incidents:Number(json.incidents??0),
     reminders:Number(json.reminders??0),
     ot:Number(json.ot??0),
     attendance:Number(json.attendance??0),
    });
   }catch{/* el menú sigue usable aunque el contador tarde */}
  }
  void load();
  const id=setInterval(()=>{void load();},60_000);
  return()=>{cancelled=true;clearInterval(id)};
 },[]);
 return <AdminBadgesContext.Provider value={current}>{children}</AdminBadgesContext.Provider>;
}

export function useAdminBadges(){
 return useContext(AdminBadgesContext);
}
