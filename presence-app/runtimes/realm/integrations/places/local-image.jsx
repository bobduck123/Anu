// Remote example photographs and third-party embeds stay offline.
export default function LocalImage({alt}){
  return <span className="print-placeholder" aria-label={alt} role="img"/>;
}
