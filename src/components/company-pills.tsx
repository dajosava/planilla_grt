import Link from "next/link";
import {COMPANIES,type Company} from "@/lib/companies";

export function CompanyPills({
 company,hrefFor,counts,
}:{
 company:Company;
 hrefFor:(company:Company)=>string;
 counts?:Partial<Record<Company,number>>;
}){
 return (
  <nav className="company-pills" aria-label="Sociedades">
   {COMPANIES.map(c=>{
    const on=c===company;
    return (
     <Link
      key={c}
      href={hrefFor(c)}
      className={`company-pill${on?" is-on":""}`}
      aria-current={on?"page":undefined}
     >
      {c}
      {counts?<span>({counts[c]??0})</span>:null}
     </Link>
    );
   })}
  </nav>
 );
}
