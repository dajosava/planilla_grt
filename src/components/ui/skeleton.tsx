import {PageLoading} from "@/components/ui/page-loading";

export function Skeleton({height=16,width="100%"}:{height?:number;width?:string|number}){
 return <div className="skeleton" style={{height,width}} aria-hidden="true"/>;
}

export function PageSkeleton({label="Cargando contenido…"}:{label?:string}){
 return <PageLoading label={label}/>;
}
