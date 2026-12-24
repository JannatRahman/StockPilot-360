import {useSession} from "@/lib/auth-client";

const SuperAdminHomePage = () => {

  const {data: session, isPending} = useSession();
  const user = session?.user;
  return (
    <div>
      super
    </div>
  );
};

export default SuperAdminHomePage;
