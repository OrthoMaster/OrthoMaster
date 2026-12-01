import React from 'react'

import { createStackNavigator } from '@react-navigation/stack';
import { Platform } from 'react-native';
import { ToolsView } from '../../views/tools/ToolsView';
import { QueChoisirView } from '../../views/tools/components/QueChoisir/View/QueChoisirView';
import { FinalQC } from "../../views/tools/components/QueChoisir/FinalView/FinalQC";
import { ContentDisplayer } from '../../views/content/ContentDisplayer';
import ReturnButtonIcon from '../components/ReturnButton';
import { Scat6Space } from './Scat6Space';

// import { SolarFilterScreen } from '../../views/product/SolarFilterScreen';
// import { ProductsScreen } from '../../views/product/ProductsScreen';
// import { ProtocolScreen } from '../../views/product/ProtocolScreen';

const ToolsStackNav = createStackNavigator();

export const ToolsStack = ({ navigation, route }) => {

  return (
    <ToolsStackNav.Navigator
      id={"tools-stack"}
      initialRouteName='tools-home'
      screenOptions={{ title: 'Outils' }}
    >
      <ToolsStackNav.Screen
        name="tools-home"
        component={ToolsView}
        options={{ headerShown: false }}
      />
      <ToolsStackNav.Screen
        name="tools-content"
        component={ContentDisplayer}
        options={{ headerShown: false }}
      />
      <ToolsStackNav.Screen
        name="tools-que-choisir"
        component={QueChoisirView}
        options={{
          headerShown: true,
          headerTitle: "",
          headerBackButtonDisplayMode: "minimal",
          headerTintColor: '#000',
          headerTransparent: true,
          headerBackImage: () => (<ReturnButtonIcon />)
        }}
      />

      <ToolsStackNav.Screen
        name={'tools-que-choisir-final'}
        component={FinalQC}
        options={{ headerShown: false, title: 'Que choisir ?' }}
      />

      {/* SCAT6 : espace des médecins (comptes non étudiants), avec sa propre barre d'onglets. */}
      <ToolsStackNav.Screen
        name="tools-scat6"
        component={Scat6Space}
        options={{ headerShown: false, title: 'SCAT6' }}
      />

      {/* <ToolsStackNav.Screen
        name={'new-que-choisir'}
        component={SolarFilterScreen}
        options={{ headerShown: false }}
      />
      <ToolsStackNav.Screen
        name={'products-view'}
        component={ProductsScreen}
        options={{ headerShown: false }}
      />
      <ToolsStackNav.Screen
        name={'protocol-view'}
        component={ProtocolScreen}
        options={{ headerShown: false }}
      /> */}
    </ToolsStackNav.Navigator>
  );
}
