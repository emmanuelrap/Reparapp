import { Image } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import type { MediaKind } from '../domain/job-media';

function VideoPreview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, player => { player.loop = false; });
  return <VideoView player={player} nativeControls contentFit="contain" style={{ width: '100%', height: 240 }} accessibilityLabel="Video del trabajo con controles de reproducción" />;
}
export function MediaPreview({ uri, kind }: { uri: string; kind: MediaKind }) {
  return kind === 'photo' ? <Image source={{ uri }} resizeMode="contain" style={{ width: '100%', height: 240 }} accessibilityLabel="Foto del trabajo" /> : <VideoPreview uri={uri} />;
}
