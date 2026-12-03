import { MANUAL_VIDEOS } from "../lib/manual-videos";

export default function ManualVideos({ slug }: { slug: string }) {
  const videos = MANUAL_VIDEOS[slug];
  if (!videos || videos.length === 0) return null;
  return (
    <section style={{ margin: "20px 0" }}>
      <h2 style={{ fontSize: 20, margin: "0 0 10px", color: "#ffffff" }}>
        Watch the video guide
      </h2>
      {videos.map((v, i) => (
        <div key={i} style={{ margin: "14px 0" }}>
          <p style={{ margin: "0 0 6px", fontWeight: 700, color: "#d4af37" }}>{v.title}</p>
          <video
            controls
            preload="none"
            playsInline
            style={{ width: "100%", borderRadius: 8, background: "#000" }}
          >
            <source src={v.url} type="video/mp4" />
            Your browser cannot play this video.
          </video>
        </div>
      ))}
    </section>
  );
}
