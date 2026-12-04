import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Search as SearchIcon } from 'lucide-react-native';
import { api } from '../src/api';
import Gate from '../src/components/Gate';
import ProfileTile from '../src/components/ProfileTile';
import { Chip, Empty, Header, Input, Screen } from '../src/components/ui';
import { INTEREST_OPTIONS } from '../src/format';
import { C, T } from '../src/theme';

function Search() {
  const { width } = useWindowDimensions();
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const tileW = (width - 32 - 12) / 2;

  useEffect(() => {
    if (q.trim().length < 2) {
      setResults(null);
      return;
    }
    setBusy(true);
    const t = setTimeout(() => {
      api('/search?q=' + encodeURIComponent(q.trim()))
        .then((r) => setResults(r.results))
        .catch(() => setResults([]))
        .finally(() => setBusy(false));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <Screen>
      <Header back title="Search" />
      <Input
        style={{ marginHorizontal: 16 }}
        icon={SearchIcon}
        placeholder="Name, city, interest, job…"
        value={q}
        onChangeText={setQ}
        autoFocus
        autoCapitalize="none"
        returnKeyType="search"
        right={busy ? <ActivityIndicator color={C.primary} /> : null}
      />
      {results === null ? (
        <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          <Text style={[T.label, { marginBottom: 10 }]}>Try an interest</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {INTEREST_OPTIONS.slice(0, 18).map((t) => (
              <Chip key={t} small label={t} onPress={() => setQ(t)} />
            ))}
          </View>
        </ScrollView>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(p) => p.email}
          numColumns={2}
          columnWrapperStyle={{ gap: 12 }}
          contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Empty icon={SearchIcon} title="No one found" text="Try a different name, city or interest." />}
          renderItem={({ item }) => <ProfileTile p={item} width={tileW} />}
        />
      )}
    </Screen>
  );
}

export default function SearchScreen() {
  return (
    <Gate need="profile">
      <Search />
    </Gate>
  );
}
