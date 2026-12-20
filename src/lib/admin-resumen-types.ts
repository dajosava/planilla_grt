import type {DashboardSession} from "@/components/personnel-day-board";

export type AdminResumenPayload={
 today:string;
 nowIso:string;
 dateLabel:string;
 shiftLabel:string;
 insight:string;
 longOpen:number;
 activeCount:number;
 companySub:string;
 activeTrend:number[];
 openCount:number;
 openSub:string;
 openTrend:number[];
 closedTotal:number;
 closedSub:string;
 closedTrend:number[];
 otHoursLabel:string;
 otLimitPct:number;
 otTrend:number[];
 otTitle:string;
 sessions:DashboardSession[];
 closeChecks:Array<{label:string;detail:string;done:boolean;href:string}>;
};
