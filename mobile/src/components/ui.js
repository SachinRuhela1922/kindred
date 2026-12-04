import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { BadgeCheck, ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mediaUrl } from '../api';
import { avatarColor } from '../format';
import { C, GRAD, R, shadow, T } from '../theme';

export const tap = (style = Haptics.ImpactFeedbackStyle.Light) => Haptics.impactAsync(style).catch(() => {});

/** Pressable that gently shrinks while pressed. */
export function Press({ onPress, style, children, scale = 0.96, haptic = true, disabled, ...rest }) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (n) => Animated.spring(v, { toValue: n, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  return (
    <Pressable
      disabled={disabled}
      onPressIn={() => to(scale)}
      onPressOut={() => to(1)}
      onPress={(e) => {
        if (haptic) tap();
        onPress?.(e);
      }}
      {...rest}
    >
      <Animated.View style={[style, { transform: [{ scale: v }] }, disabled && { opacity: 0.5 }]}>{children}</Animated.View>
    </Pressable>
  );
}

const SIZES = { sm: { h: 38, px: 14, fs: 14, ic: 16 }, md: { h: 50, px: 20, fs: 16, ic: 18 }, lg: { h: 56, px: 24, fs: 17, ic: 20 } };

/** variant: brand | gold | violet | dark | outline | soft | ghost | danger */
export function Button({ title, onPress, variant = 'brand', size = 'md', icon: Icon, loading, disabled, style, textStyle, full = true }) {
  const s = SIZES[size];
  const gradient = { brand: GRAD.brand, gold: GRAD.gold, violet: GRAD.violet, dark: GRAD.dark }[variant];
  const color = gradient || variant === 'danger' ? C.white : variant === 'outline' || variant === 'ghost' ? C.text : C.primary;
  const box = [
    styles.btn,
    { height: s.h, paddingHorizontal: s.px, alignSelf: full ? 'stretch' : 'flex-start' },
    variant === 'outline' && { borderWidth: 1.5, borderColor: C.border, backgroundColor: C.bg },
    variant === 'soft' && { backgroundColor: C.primarySoft },
    variant === 'danger' && { backgroundColor: C.danger },
    style,
  ];
  const inner = (
    <>
      {loading ? <ActivityIndicator color={color} /> : Icon ? <Icon size={s.ic} color={color} strokeWidth={2.4} /> : null}
      {!!title && <Text style={[{ color, fontSize: s.fs, fontWeight: '700' }, textStyle]}>{title}</Text>}
    </>
  );
  return (
    <Press onPress={onPress} disabled={disabled || loading} style={{ alignSelf: full ? 'stretch' : 'flex-start' }}>
      {gradient ? (
        <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={box}>
          {inner}
        </LinearGradient>
      ) : (
        <View style={box}>{inner}</View>
      )}
    </Press>
  );
}

export function IconButton({ icon: Icon, onPress, size = 44, color = C.text, bg = C.soft, iconSize, fill, style, badge, haptic = true }) {
  return (
    <Press onPress={onPress} haptic={haptic} scale={0.9} style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Icon size={iconSize || size * 0.46} color={color} fill={fill || 'transparent'} strokeWidth={2.3} />
      {!!badge && <View style={styles.dot} />}
    </Press>
  );
}

export function Screen({ children, style, edges = ['top'], bg = C.bg }) {
  const insets = useSafeAreaInsets();
  return <View style={[{ flex: 1, backgroundColor: bg, paddingTop: edges.includes('top') ? insets.top : 0, paddingBottom: edges.includes('bottom') ? insets.bottom : 0 }, style]}>{children}</View>;
}

export function Header({ title, subtitle, back, right, large, onBack }) {
  return (
    <View style={[styles.header, large && { paddingTop: 6, paddingBottom: 10 }]}>
      {back && <IconButton icon={ChevronLeft} onPress={onBack || (() => (router.canGoBack() ? router.back() : router.replace('/discover')))} bg="transparent" iconSize={26} style={{ marginLeft: -8 }} />}
      <View style={{ flex: 1 }}>
        <Text style={large ? T.h1 : [T.h3, { fontSize: 18 }]} numberOfLines={1}>
          {title}
        </Text>
        {!!subtitle && (
          <Text style={T.small} numberOfLines={1}>
            {subtitle}
          </Text>
        )}
      </View>
      {right && <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>{right}</View>}
    </View>
  );
}

export function Input({ label, icon: Icon, hint, error, style, inputStyle, right, multiline, ...props }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={[{ gap: 6 }, style]}>
      {!!label && <Text style={styles.label}>{label}</Text>}
      <View style={[styles.input, multiline && { height: undefined, minHeight: 100, alignItems: 'flex-start', paddingVertical: 12 }, focus && { borderColor: C.primary, backgroundColor: C.bg }, !!error && { borderColor: C.danger }]}>
        {Icon && <Icon size={18} color={focus ? C.primary : C.faint} />}
        <TextInput
          placeholderTextColor={C.faint}
          style={[{ flex: 1, fontSize: 16, color: C.text, paddingVertical: 0 }, multiline && { textAlignVertical: 'top', minHeight: 76 }, inputStyle]}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          multiline={multiline}
          {...props}
        />
        {right}
      </View>
      {!!(error || hint) && <Text style={[T.small, error && { color: C.danger }]}>{error || hint}</Text>}
    </View>
  );
}

export function Chip({ label, selected, onPress, icon: Icon, tone = C.primary, small }) {
  return (
    <Press onPress={onPress} scale={0.94} style={[styles.chip, small && { paddingVertical: 6, paddingHorizontal: 12 }, selected && { backgroundColor: tone, borderColor: tone }]}>
      {Icon && <Icon size={15} color={selected ? C.white : C.text} />}
      <Text style={{ color: selected ? C.white : C.text, fontWeight: '600', fontSize: small ? 13 : 14 }}>{label}</Text>
    </Press>
  );
}

/** Read-only pill (profile details). */
export function Pill({ icon: Icon, label, tone = C.text, bg = C.soft, highlight }) {
  return (
    <View style={[styles.pill, { backgroundColor: highlight ? C.primarySoft : bg }]}>
      {Icon && <Icon size={14} color={highlight ? C.primary : tone} />}
      <Text style={{ color: highlight ? C.primary : tone, fontSize: 13, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

export function Avatar({ uri, name = '?', size = 48, online, ring, style }) {
  const inner = uri ? (
    <Image source={{ uri: mediaUrl(uri, 256) }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.soft2 }} contentFit="cover" transition={150} recyclingKey={uri} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: avatarColor(name), alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: C.white, fontWeight: '800', fontSize: size * 0.4 }}>{String(name)[0]?.toUpperCase()}</Text>
    </View>
  );
  return (
    <View style={style}>
      {ring ? (
        <LinearGradient colors={ring === 'seen' ? [C.soft2, C.soft2] : GRAD.brand} style={{ padding: 2.5, borderRadius: size }}>
          <View style={{ padding: 2, backgroundColor: C.bg, borderRadius: size }}>{inner}</View>
        </LinearGradient>
      ) : (
        inner
      )}
      {online && <View style={[styles.online, { width: size * 0.28, height: size * 0.28, borderRadius: size }]} />}
    </View>
  );
}

export function VerifiedBadge({ size = 18 }) {
  return <BadgeCheck size={size} color={C.white} fill={C.sky} strokeWidth={2.2} />;
}

export function Badge({ text, tone = 'primary' }) {
  const map = { primary: [C.primarySoft, C.primary], success: [C.successSoft, C.success], warning: [C.goldSoft, '#b45309'], danger: [C.dangerSoft, C.danger], muted: [C.soft, C.muted], sky: [C.skySoft, C.sky] };
  const [bg, fg] = map[tone] || map.primary;
  return (
    <View style={{ backgroundColor: bg, borderRadius: R.full, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' }}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: '700', textTransform: 'capitalize' }}>{text}</Text>
    </View>
  );
}

export function CountBadge({ n, style }) {
  if (!n) return null;
  return (
    <View style={[styles.count, style]}>
      <Text style={{ color: C.white, fontSize: 11, fontWeight: '800' }}>{n > 99 ? '99+' : n}</Text>
    </View>
  );
}

export function Card({ children, style, onPress }) {
  if (onPress)
    return (
      <Press onPress={onPress} scale={0.98} style={[styles.card, style]}>
        {children}
      </Press>
    );
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Loader({ style, color = C.primary }) {
  return <ActivityIndicator color={color} size="large" style={[{ marginVertical: 40 }, style]} />;
}

export function Empty({ icon: Icon, title, text, action, tone = C.primary }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1800, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [pulse]);
  return (
    <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 28, gap: 10 }}>
      <View style={{ width: 96, height: 96, alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 48, backgroundColor: tone, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.4] }) }] }]} />
        <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' }}>{Icon && <Icon size={36} color={tone} />}</View>
      </View>
      <Text style={[T.h3, { textAlign: 'center', fontSize: 19 }]}>{title}</Text>
      {!!text && <Text style={[T.muted, { textAlign: 'center' }]}>{text}</Text>}
      {action && <View style={{ marginTop: 10, alignSelf: 'stretch' }}>{action}</View>}
    </View>
  );
}

/** A settings-style row. */
export function Row({ icon: Icon, iconColor = C.text, iconBg = C.soft, title, subtitle, right, onPress, danger, chevron = !!onPress }) {
  const body = (
    <View style={styles.row}>
      {Icon && (
        <View style={[styles.rowIcon, { backgroundColor: danger ? C.dangerSoft : iconBg }]}>
          <Icon size={19} color={danger ? C.danger : iconColor} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={[{ fontSize: 16, fontWeight: '600', color: danger ? C.danger : C.text }]}>{title}</Text>
        {!!subtitle && <Text style={[T.small, { marginTop: 2 }]}>{subtitle}</Text>}
      </View>
      {right}
      {chevron && <ChevronRight size={18} color={C.faint} />}
    </View>
  );
  return onPress ? (
    <Press onPress={onPress} scale={0.98}>
      {body}
    </Press>
  ) : (
    body
  );
}

export function SwitchRow({ icon, title, subtitle, value, onChange, disabled }) {
  return (
    <Row
      icon={icon}
      title={title}
      subtitle={subtitle}
      chevron={false}
      right={
        <Switch
          value={!!value}
          disabled={disabled}
          onValueChange={(v) => {
            tap();
            onChange(v);
          }}
          trackColor={{ true: C.primary, false: C.soft2 }}
          thumbColor={C.white}
        />
      }
    />
  );
}

export function Section({ title, children, style }) {
  return (
    <View style={[{ marginTop: 22 }, style]}>
      {!!title && <Text style={[T.label, { marginBottom: 8, marginHorizontal: 4 }]}>{title}</Text>}
      <View style={styles.section}>{children}</View>
    </View>
  );
}

export function Segmented({ options, value, onChange, style }) {
  return (
    <View style={[styles.seg, style]}>
      {options.map(([k, label, Icon]) => {
        const on = value === k;
        return (
          <Press key={k} onPress={() => onChange(k)} scale={0.97} style={[styles.segItem, on && styles.segOn]}>
            {Icon && <Icon size={15} color={on ? C.text : C.muted} />}
            <Text style={{ fontWeight: '700', color: on ? C.text : C.muted, fontSize: 14 }}>{label}</Text>
          </Press>
        );
      })}
    </View>
  );
}

export function Progress({ value, colors = GRAD.brand, height = 8, style }) {
  return (
    <View style={[{ height, borderRadius: height, backgroundColor: C.soft2, overflow: 'hidden' }, style]}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: '100%', borderRadius: height }} />
    </View>
  );
}

/** Bottom sheet built on Modal. */
export function Sheet({ visible, onClose, title, children, scroll = true, footer }) {
  const insets = useSafeAreaInsets();
  const Body = scroll ? ScrollView : View;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: C.overlay }]} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.grabber} />
          {!!title && (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
              <Text style={[T.h2, { flex: 1 }]}>{title}</Text>
              <IconButton icon={X} size={36} onPress={onClose} />
            </View>
          )}
          <Body style={scroll ? { maxHeight: 560 } : null} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </Body>
          {footer}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Choose one option in a sheet (action menu). */
export function ActionSheet({ visible, onClose, actions }) {
  return (
    <Sheet visible={visible} onClose={onClose} scroll={false}>
      <View style={{ gap: 4, paddingTop: 4 }}>
        {actions.filter(Boolean).map((a) => (
          <Row
            key={a.title}
            icon={a.icon}
            title={a.title}
            danger={a.danger}
            chevron={false}
            onPress={() => {
              onClose();
              setTimeout(a.onPress, 250);
            }}
          />
        ))}
      </View>
    </Sheet>
  );
}

export const styles = StyleSheet.create({
  btn: { borderRadius: R.full, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  dot: { position: 'absolute', top: 8, right: 9, width: 10, height: 10, borderRadius: 5, backgroundColor: C.primary, borderWidth: 2, borderColor: C.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8, minHeight: 56 },
  label: { fontSize: 14, fontWeight: '700', color: C.text },
  input: { height: 52, borderRadius: R.md, borderWidth: 1.5, borderColor: C.border, backgroundColor: C.soft, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: R.full, borderWidth: 1.5, borderColor: C.border, backgroundColor: C.bg },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: R.full },
  online: { position: 'absolute', right: 0, bottom: 0, backgroundColor: C.online, borderWidth: 2.5, borderColor: C.bg },
  count: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  card: { backgroundColor: C.bg, borderRadius: R.lg, padding: 16, borderWidth: 1, borderColor: C.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 14 },
  rowIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  section: { backgroundColor: C.bg, borderRadius: R.lg, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
  seg: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: R.full, padding: 4 },
  segItem: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 9, borderRadius: R.full },
  segOn: { backgroundColor: C.bg, ...shadow, shadowOpacity: 0.06 },
  sheet: { backgroundColor: C.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.soft2, marginBottom: 14 },
});
