import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomTabBarProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, Library, Search } from 'lucide-react-native';
import MiniPlayer from '../components/player/MiniPlayer';
import { useTheme } from '../hooks/useTheme';
import HomeScreen from '../screens/HomeScreen';
import LibraryScreen from '../screens/LibraryScreen';
import SearchScreen from '../screens/SearchScreen';

const Tab = createBottomTabNavigator();

const APPLE_RED = '#FA243C';
const INACTIVE = '#8E8E93';

/** Floating mini-player pill + detached floating tab pill. Solid theme surfaces, no blur. */
const CustomTabBar: React.FC<BottomTabBarProps> = ({ state, descriptors, navigation }) => {
    const theme = useTheme();
    const insets = useSafeAreaInsets();

    return (
        <View
            style={[
                styles.wrap,
                { backgroundColor: theme.background, paddingBottom: Math.max(insets.bottom, 10) },
            ]}
        >
            <MiniPlayer />
            <View style={styles.pillWrap}>
                <View style={[styles.pill, { backgroundColor: theme.tabBar, borderColor: theme.divider }]}>
                    {state.routes.map((route, index) => {
                        const { options } = descriptors[route.key];
                        const focused = state.index === index;
                        const color = focused ? APPLE_RED : INACTIVE;
                        const label =
                            typeof options.tabBarLabel === 'string' ? options.tabBarLabel : options.title ?? route.name;

                        const onPress = () => {
                            const event = navigation.emit({
                                type: 'tabPress',
                                target: route.key,
                                canPreventDefault: true,
                            });
                            if (!focused && !event.defaultPrevented) {
                                navigation.navigate(route.name as never);
                            }
                        };

                        return (
                            <Pressable
                                key={route.key}
                                accessibilityRole="button"
                                accessibilityState={{ selected: focused }}
                                accessibilityLabel={label}
                                onPress={onPress}
                                style={styles.item}
                            >
                                {options.tabBarIcon?.({ focused, color, size: 22 })}
                                <Text style={[styles.label, { color }]}>{label}</Text>
                            </Pressable>
                        );
                    })}
                </View>
            </View>
        </View>
    );
};

const BottomTabNavigator = () => {
    return (
        <Tab.Navigator
            tabBar={(props) => <CustomTabBar {...props} />}
            screenOptions={{
                headerShown: false,
                tabBarActiveTintColor: APPLE_RED,
                tabBarInactiveTintColor: INACTIVE,
            }}
        >
            <Tab.Screen
                name="Home"
                component={HomeScreen}
                options={{ tabBarIcon: ({ color, size }) => <Home size={size} color={color} /> }}
            />
            <Tab.Screen
                name="Search"
                component={SearchScreen}
                options={{ tabBarIcon: ({ color, size }) => <Search size={size} color={color} /> }}
            />
            <Tab.Screen
                name="Library"
                component={LibraryScreen}
                options={{ tabBarIcon: ({ color, size }) => <Library size={size} color={color} /> }}
            />
        </Tab.Navigator>
    );
};

const styles = StyleSheet.create({
    wrap: { width: '100%' },
    pillWrap: { paddingHorizontal: 16 },
    pill: {
        height: 58,
        borderRadius: 29,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-around',
        paddingHorizontal: 8,
        borderWidth: 1,
        elevation: 8,
        shadowColor: '#000000',
        shadowOpacity: 0.25,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
    },
    item: { flex: 1, height: 54, alignItems: 'center', justifyContent: 'center', gap: 3 },
    label: { fontSize: 10, fontWeight: '600' },
});

export default BottomTabNavigator;
