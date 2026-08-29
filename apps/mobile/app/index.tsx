import { View, ActivityIndicator } from 'react-native'
import { useAppStore } from '../src/store'

export default function Index() {
  const sessionLoading = useAppStore((s) => s.sessionLoading)

  if (sessionLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-white dark:bg-gray-900">
        <ActivityIndicator size="large" />
      </View>
    )
  }

  return null
}
