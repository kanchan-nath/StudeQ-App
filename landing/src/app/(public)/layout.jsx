import PublicNavbar from "@/components/PublicNavbar";
import PublicFooter from "@/components/PublicFooter";

export default function PublicLayout({ children }) {
  return (
    <>
      <PublicNavbar />
      <main id="main-content">{children}</main>
      <PublicFooter />
    </>
  );
}
