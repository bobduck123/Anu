// Links and contact forms in these six fixtures have no real destination.
export default function LocalLink({children,className}){
  return <span className={className}>{children}</span>;
}
export function PublicEnquiryDialog(){
  return <p className="offline-note">Preview room · Enquiries are closed</p>;
}
