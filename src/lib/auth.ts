import { betterAuth } from "better-auth";
// import { prismaAdapter } from "better-auth/adapters/prisma";
 

export const auth = betterAuth({
  emailAndPassword: { 
    enabled: true, 
  }, 
  additionalFields: { 
    role: { 
      type: "string", 
      defaultValue: "viwer", 
    },
    name: { 
      type: "string",
    }, 
  },
  socialProviders: { 
    github: { 
      clientId: process.env.GOOGLE_CLIENT_ID as string, 
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string, 
    }, 
  }, 
});
    // database: prismaAdapter(prisma, {
    //     provider: "postgresql", // or "mysql", "sqlite", ...etc
    // })

