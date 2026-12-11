import { ImageResponse } from "next/og";

export async function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #FFB5A7 0%, #FCD5CE 45%, #B8E0D2 100%)",
        }}
      >
        <div
          style={{
            width: "300px",
            height: "300px",
            borderRadius: "999px",
            background: "#FDF8F4",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 24px 60px rgba(74, 59, 64, 0.16)",
          }}
        >
          <div
            style={{
              width: "110px",
              height: "110px",
              borderRadius: "999px",
              background: "#FF9E8A",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "999px",
                background: "#FDF8F4",
              }}
            />
          </div>
        </div>
      </div>
    ),
    {
      width: 512,
      height: 512,
    }
  );
}
