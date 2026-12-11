import { ImageResponse } from "next/og";

export const size = {
  width: 192,
  height: 192,
};

export const contentType = "image/png";

export default function Icon() {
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
          borderRadius: "48px",
        }}
      >
        <div
          style={{
            width: "118px",
            height: "118px",
            borderRadius: "999px",
            background: "#FDF8F4",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 12px 30px rgba(74, 59, 64, 0.14)",
          }}
        >
          <div
            style={{
              width: "42px",
              height: "42px",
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
