import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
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
            width: "114px",
            height: "114px",
            borderRadius: "999px",
            background: "#FDF8F4",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 10px 24px rgba(74, 59, 64, 0.16)",
          }}
        >
          <div
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "999px",
              background: "#FF9E8A",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                width: "14px",
                height: "14px",
                borderRadius: "999px",
                background: "#FDF8F4",
              }}
            />
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
