import { ActivityIndicator, StyleSheet, View, type ViewStyle } from 'react-native';
import { Colors } from '@/src/constants/theme';

interface LoaderProps {
  size?: 'small' | 'large';
  style?: ViewStyle;
}

/** A spinner that fills its parent and centres itself. */
export function Loader({ size = 'large', style }: LoaderProps) {
  return (
    <View style={[styles.container, style]}>
      <ActivityIndicator size={size} color={Colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
