export function EmployeeSelect({
 employees,
 defaultEmployeeId,
}:{
 employees:{id:string;full_name:string;code:string}[];
 /** Si viene del filtro de asistencia, preselecciona ese empleado. */
 defaultEmployeeId?:string;
}){
 const preset=defaultEmployeeId&&employees.some(e=>e.id===defaultEmployeeId)?defaultEmployeeId:"";
 return (
  <label>Empleado
   <select name="employee_id" required defaultValue={preset||""}>
    <option value="" disabled>Selecciona un empleado</option>
    {employees.map(e=>(
     <option key={e.id} value={e.id}>{e.code} · {e.full_name}</option>
    ))}
   </select>
  </label>
 );
}
