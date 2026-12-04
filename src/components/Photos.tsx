import Ionicons from '@expo/vector-icons/Ionicons';
import { Skeleton } from './feedback';
import { useEffect, useState } from 'react';
import { Image, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { deletePhoto, loadPhoto, pickPhotos, savePhoto } from '@/lib/photos';
import { newId, useStore, Workout } from '@/lib/store';
import { Button, Card, colors, confirmDelete, styles } from './ui';

/** Fotos zum Training: hinzufügen, ansehen, löschen */
export function WorkoutPhotos({ w }: { w: Workout }) {
  const { update } = useStore();
  const ids = w.photos ?? [];
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [big, setBig] = useState<string | null>(null);
  useEffect(() => {
    ids.forEach((id) => !urls[id] && loadPhoto(id).then((u) => u && setUrls((x) => ({ ...x, [id]: u }))).catch(() => {}));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join(',')]);
  if (Platform.OS !== 'web') return null;

  const add = async () => {
    const pics = await pickPhotos();
    const newIds: string[] = [];
    for (const p of pics) {
      const id = newId();
      await savePhoto(id, p);
      newIds.push(id);
      setUrls((x) => ({ ...x, [id]: p }));
    }
    if (newIds.length) update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === w.id ? { ...x, photos: [...(x.photos ?? []), ...newIds] } : x)) }));
  };
  const remove = (id: string) =>
    confirmDelete('Foto löschen?', 'Das Foto wird vom Handy entfernt.', () => {
      deletePhoto(id).catch(() => {});
      setBig(null);
      update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === w.id ? { ...x, photos: (x.photos ?? []).filter((p) => p !== id) } : x)) }));
    });

  return (
    <Card>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text style={styles.h2}>Fotos</Text>
        <Button title="Hinzufügen" icon="camera-outline" small variant="ghost" onPress={add} />
      </View>
      {ids.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {ids.map((id) => (
            <Pressable key={id} onPress={() => setBig(id)}>
              {urls[id] ? <Image source={{ uri: urls[id] }} style={{ width: 120, height: 120, borderRadius: 12 }} /> : <View style={{ width: 120, height: 120, borderRadius: 12, backgroundColor: colors.seg }} />}
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <Text style={styles.muted}>Halte schöne Momente fest. Fotos bleiben nur auf deinem Handy.</Text>
      )}
      <Modal visible={!!big} transparent animationType="fade" onRequestClose={() => setBig(null)}>
        <Pressable onPress={() => setBig(null)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center' }}>
          {big && urls[big] && <Image source={{ uri: urls[big] }} style={{ width: '100%', height: '75%' }} resizeMode="contain" />}
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 30, marginTop: 20 }}>
            <Pressable onPress={() => big && remove(big)} hitSlop={10}><Ionicons name="trash-outline" size={26} color="#fff" /></Pressable>
            <Pressable onPress={() => setBig(null)} hitSlop={10}><Ionicons name="close" size={28} color="#fff" /></Pressable>
          </View>
        </Pressable>
      </Modal>
    </Card>
  );
}

/** Kleines Vorschaubild für Listen (erstes Foto) */
export function PhotoThumb({ id, size = 130 }: { id: string; size?: number }) {
  const [u, setU] = useState<string>();
  useEffect(() => {
    loadPhoto(id).then((x) => x && setU(x)).catch(() => {});
  }, [id]);
  return u ? <Image source={{ uri: u }} style={{ width: '100%', height: size }} resizeMode="cover" /> : <Skeleton height={size} radius={0} />;
}
