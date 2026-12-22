import { redirect } from "next/navigation";

const Page = () => {
  redirect("/indirim-yorum?tab=yorumlar");
};

export default Page;
