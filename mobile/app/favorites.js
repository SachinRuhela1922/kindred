import { useCallback, useState } from 'react';
import { FlatList, useWindowDimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Bookmark } from 'lucide-react-native';
import { api } from '../src/api';
import Gate from '../src/components/Gate';
import ProfileTile from '../src/components/ProfileTile';
import { Empty, Header, Loader, Screen } from '../src/components/ui';

function Favorites() {
  const { width } = useWindowDimensions();
  const [list, setList] = useState(null);
  const tileW = (width - 32 - 12) / 2;
  useFocusEffect(
    useCallback(() => {
      api('/favorites')
        .then((r) => setList(r.profiles))
        .catch(() => setList([]));
    }, [])
  );
  return (
    <Screen>
      <Header back title="Favorites" subtitle="Profiles you saved for later" />
      {!list ? (
        <Loader />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(p) => p.email}
          numColumns={2}
          columnWrapperStyle={{ gap: 12 }}
          contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
          ListEmptyComponent={<Empty icon={Bookmark} title="No favorites yet" text="Tap the bookmark on any profile to save it here. Favorites also see your stories." />}
          renderItem={({ item }) => <ProfileTile p={item} width={tileW} />}
        />
      )}
    </Screen>
  );
}

export default function FavoritesScreen() {
  return (
    <Gate need="profile">
      <Favorites />
    </Gate>
  );
}
