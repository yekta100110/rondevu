import process from "node:process";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { WEBSITE_URL } from "@rondevu/lib/constants";
import { getSafeRedirectUrl } from "@rondevu/lib/getSafeRedirectUrl";
import prisma from "@rondevu/prisma";
import { IS_GOOGLE_LOGIN_ENABLED } from "@server/lib/constants";
import { jwtVerify } from "jose";
import type { GetServerSidePropsContext } from "next";
import { getCsrfToken } from "next-auth/react";

export async function getServerSideProps(context: GetServerSidePropsContext) {
  const { req, query } = context;

  let session = null;
  try {
    session = await getServerSession({ req });
  } catch (error) {
    console.error("[auth/login] Failed to resolve server session:", error);
  }

  const verifyJwt = (jwt: string) => {
    const secret = new TextEncoder().encode(process.env.RONDEVU_ENCRYPTION_KEY);

    return jwtVerify(jwt, secret, {
      issuer: WEBSITE_URL,
      audience: `${WEBSITE_URL}/auth/login`,
      algorithms: ["HS256"],
    });
  };

  let totpEmail = null;
  if (context.query.totp) {
    try {
      const decryptedJwt = await verifyJwt(context.query.totp as string);
      if (decryptedJwt.payload) {
        totpEmail = decryptedJwt.payload.email as string;
      } else {
        return {
          redirect: {
            destination: "/auth/error?error=JWT%20Invalid%20Payload",
            permanent: false,
          },
        };
      }
    } catch {
      return {
        redirect: {
          destination: "/auth/error?error=Invalid%20JWT%3A%20Please%20try%20again",
          permanent: false,
        },
      };
    }
  }

  if (session) {
    const { callbackUrl } = query;

    if (callbackUrl) {
      try {
        const destination = getSafeRedirectUrl(callbackUrl as string);
        if (destination) {
          return {
            redirect: {
              destination,
              permanent: false,
            },
          };
        }
      } catch (e) {
        console.warn(e);
      }
    }

    return {
      redirect: {
        destination: "/bugun",
        permanent: false,
      },
    };
  }

  try {
    const userExists = await prisma.user.findFirst({ select: { id: true } });
    if (!userExists) {
      // Proceed to new onboarding to create first admin user
      return {
        redirect: {
          destination: "/auth/setup",
          permanent: false,
        },
      };
    }
  } catch (error) {
    console.error("[auth/login] Failed to check initial user existence:", error);
  }

  let csrfToken: string | null = null;
  try {
    csrfToken = (await getCsrfToken(context)) ?? null;
  } catch (error) {
    console.error("[auth/login] Failed to get CSRF token:", error);
  }

  return {
    props: {
      csrfToken,
      isGoogleLoginEnabled: IS_GOOGLE_LOGIN_ENABLED,
      isOutlookLoginEnabled: false,
      totpEmail,
    },
  };
}
