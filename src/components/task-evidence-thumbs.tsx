"use client";

type Evidence={
 id:string;
 kind:string;
 comment_text?:string|null;
 created_at?:string;
};

export function TaskEvidenceThumbs({items}:{items:Evidence[]}){
 const photos=items.filter(e=>e.kind==="photo");
 const comments=items.filter(e=>e.kind==="comment"&&e.comment_text?.trim());
 if(!photos.length&&!comments.length)return null;

 return (
  <div className="ops-task-evidence">
   {photos.length?(
    <div className="photo-thumbs">
     {photos.map((p,i)=>(
      <a
       key={p.id}
       className="photo-thumb"
       href={`/api/evidencias-tarea/${p.id}`}
       target="_blank"
       rel="noopener"
       title="Ver evidencia fotográfica"
      >
       {/* eslint-disable-next-line @next/next/no-img-element */}
       <img
        src={`/api/evidencias-tarea/${p.id}`}
        alt={`Evidencia ${i+1}`}
        loading="lazy"
       />
       <span className="photo-thumb-label">Foto {photos.length>1?i+1:""}</span>
      </a>
     ))}
    </div>
   ):null}
   {comments.map(c=>(
    <p key={c.id} className="ops-task-evidence-comment muted small">
     “{c.comment_text}”
    </p>
   ))}
  </div>
 );
}
