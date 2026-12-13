import {Text} from 'react-native-paper';
import {Platform,View} from 'react-native';
import type {AccountAccess} from '../data/workshop-read';
import {RecordAction} from './forms';
import {ActionButton,DataState} from './components';
import {Page,styles} from './shared';
import {SectionHeading} from './workspace';
import {WorkMasthead} from './work-surfaces';

export function WorkshopAccessSelector({account,loading,accessError,logoutError,logoutErrorId,leaving,onRetryAccess,onSelect,onCreateBusiness,onLogout}:{
 account:AccountAccess|undefined;loading:boolean;accessError:string;logoutError:string;logoutErrorId:string;leaving:boolean;
 onRetryAccess:()=>void;onSelect:(id:string)=>void;onCreateBusiness?:()=>void;onLogout:()=>void;
}){
 return <Page>
  <WorkMasthead label="ACCESO AL NEGOCIO"><SectionHeading prominent title={account?'Seleccionar negocio o local':'Preparando tu acceso'} subtitle={account?.profile.name}/></WorkMasthead>
  <DataState loading={loading} error={accessError} onRetry={onRetryAccess}/>
  {logoutError?<View nativeID={logoutErrorId} accessibilityLabel={logoutError} {...(Platform.OS==='web'?{tabIndex:-1}:{})}><DataState error={logoutError}/></View>:null}
  {account?<>
   <SectionHeading title="Negocios disponibles"/>
   <View style={styles.gap}>
    {!account.workshops.length?<Text>{onCreateBusiness?'No tienes negocios con acceso activo. Puedes configurar el tuyo o consultar al propietario del negocio.':'No tienes negocios con acceso activo. Consulta al propietario o administrador.'}</Text>:
     account.workshops.map(w=><RecordAction key={w.id} label={w.name} description={w.role==='owner'?'Propietario':'Operador'} appearance="card" disabled={loading||leaving} onPress={()=>onSelect(w.id)}/>)}
   </View>
   <ActionButton onPress={onRetryAccess} loading={loading}>Actualizar accesos</ActionButton>
  </>:null}
  {onCreateBusiness&&!loading&&(!account||!account.workshops.some(w=>w.role==='owner'))?<ActionButton mode="outlined" onPress={onCreateBusiness}>Configurar mi negocio</ActionButton>:null}
  <ActionButton icon="logout" onPress={onLogout} loading={leaving}>Cerrar sesión</ActionButton>
 </Page>;
}
