import { useEffect, useRef } from 'react'
import { Animated, Text, StyleSheet } from 'react-native'
import type { ToastType } from '../hooks/useToast'

interface Props {
  text: string
  type: ToastType
}

export function Toast({ text, type }: Props) {
  const opacity = useRef(new Animated.Value(0)).current

  useEffect(() => {
    Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.delay(2200),
      Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start()
  }, [text, type])

  const bg   = type === 'success' ? 'rgba(52,211,153,0.14)' : 'rgba(248,113,113,0.14)'
  const bdr  = type === 'success' ? 'rgba(52,211,153,0.30)' : 'rgba(248,113,113,0.30)'
  const color = type === 'success' ? '#34D399' : '#F87171'

  return (
    <Animated.View style={[s.wrap, { opacity, backgroundColor: bg, borderColor: bdr }]}>
      <Text style={[s.text, { color }]}>{text}</Text>
    </Animated.View>
  )
}

const s = StyleSheet.create({
  wrap: {
    position: 'absolute',
    bottom: 160,
    left: 20,
    right: 20,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    zIndex: 999,
  },
  text: { fontSize: 13, fontWeight: '600' },
})
