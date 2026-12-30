import type { GetServerSideProps } from "next"

export const getServerSideProps: GetServerSideProps = async () => ({
  redirect: {
    destination: "/app",
    permanent: true,
  },
})

export default function InstallRedirect() {
  return null
}
