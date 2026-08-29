import { View, Text } from 'react-native'

export default function Dashboard() {
  return (
    <View className="flex-1 p-6 bg-white dark:bg-gray-900">
      <Text className="text-3xl font-bold text-gray-900 dark:text-white">Dashboard</Text>
      <Text className="mt-2 text-gray-500 dark:text-gray-400">Your learning overview</Text>
    </View>
  )
}
