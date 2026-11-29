"use client";

import {createContext,useContext,type ReactNode} from "react";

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
 return <AdminBadgesContext.Provider value={badges}>{children}</AdminBadgesContext.Provider>;
}

export function useAdminBadges(){
 return useContext(AdminBadgesContext);
}
