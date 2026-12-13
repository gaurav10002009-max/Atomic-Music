import React from 'react';
import { View } from 'react-native';
import { BottomTabBar, BottomTabBarProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Home, Library, Search } from 'lucide-react-native';
import HomeScreen from '../screens/HomeScreen';
import SearchScreen from '../screens/SearchScreen';
import LibraryScreen from '../screens/LibraryScreen';
import MiniPlayer from '../components/player/MiniPlayer';
import { COLORS } from '../config/theme';
import { useTheme } from '../hooks/useTheme';

const Tab = createBottomTabNavigator();

// One mini-player for all tabs, docked right above the tab bar.
const renderTabBar = (props: BottomTabBarProps) => (
    <View style={{ backgroundColor: COLORS.background }}>
        <MiniPlayer />
        <BottomTabBar {...props} />
    </View>
);

const BottomTabNavigator = () => {
    const theme = useTheme();
    return (
        <Tab.Navigator
            tabBar={renderTabBar}
            screenOptions={{
                headerShown: false,
                tabBarStyle: {
                    backgroundColor: '#0C0C0D',
                    borderTopColor: COLORS.divider,
                    borderTopWidth: 0.5,
                },
                tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
                tabBarActiveTintColor: theme.accent,
                tabBarInactiveTintColor: COLORS.textSecondary,
            }}
        >
            <Tab.Screen
                name="Home"
                component={HomeScreen}
                options={{
                    tabBarLabel: 'Listen Now',
                    tabBarIcon: ({ color, size }) => <Home color={color} size={size} />,
                }}
            />
            <Tab.Screen
                name="Search"
                component={SearchScreen}
                options={{ tabBarIcon: ({ color, size }) => <Search color={color} size={size} /> }}
            />
            <Tab.Screen
                name="Library"
                component={LibraryScreen}
                options={{ tabBarIcon: ({ color, size }) => <Library color={color} size={size} /> }}
            />
        </Tab.Navigator>
    );
};

export default BottomTabNavigator;
