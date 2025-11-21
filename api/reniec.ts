const RENIEC_API_URL = "https://api.factiliza.com/v1/dni/info";

export default async function handler(
  req: { method?: string; query: { numero?: string } },
  res: {
    status: (code: number) => {
      json: (data: any) => void;
      end: () => void;
    };
    setHeader: (name: string, value: string) => void;
  }
) {
  // Solo permitir métodos GET
  if (req.method !== 'GET') {
    return res.status(405).json({
      success: false,
      error: 'Método no permitido',
    });
  }

  // Habilitar CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  // Manejar preflight
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  try {
    const dni = req.query.numero as string;

    if (!dni) {
      return res.status(400).json({
        success: false,
        error: "El parámetro 'numero' (DNI) es requerido",
      });
    }

    if (dni.length !== 8) {
      return res.status(400).json({
        success: false,
        error: "El DNI debe tener 8 dígitos",
      });
    }

    // Obtener la clave de API de las variables de entorno
    const apiKey = process.env.VITE_FACTILIZA_API_KEY || process.env.FACTILIZA_API_KEY;

    // Preparar headers con autenticación si está disponible
    const headers: HeadersInit = {
      "Content-Type": "application/json",
      "Accept": "application/json",
    };
    
    // Agregar autenticación si hay una clave de API
    if (apiKey) {
      headers["Authorization"] = `Bearer ${apiKey}`;
      headers["X-API-Key"] = apiKey;
    }
    
    // Hacer la petición a la API de RENIEC
    const response = await fetch(`${RENIEC_API_URL}/${dni}`, {
      method: "GET",
      headers,
    });

    if (!response.ok) {
      let errorMessage = `Error ${response.status}: ${response.statusText}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.message || errorData.error || errorMessage;
      } catch {
        // Si no se puede parsear el error, usar el mensaje por defecto
      }

      return res.status(response.status).json({
        success: false,
        error: errorMessage,
        message: "Error al consultar el DNI en RENIEC",
      });
    }

    let responseData;
    try {
      responseData = await response.json();
    } catch (error) {
      return res.status(500).json({
        success: false,
        error: "Error al procesar la respuesta de RENIEC",
        message: "La respuesta no es un JSON válido",
      });
    }

    // La API puede devolver los datos directamente o dentro de un objeto 'data'
    const data = responseData.data || responseData;

    // Validar que tenemos los datos mínimos
    const tieneNombres = data?.first_name || data?.full_name || data?.nombres || data?.nombre;
    const tieneApellidoPaterno = data?.first_last_name || data?.apellidoPaterno || data?.apellido_paterno;
    
    if (!data || !tieneNombres || !tieneApellidoPaterno) {
      return res.status(400).json({
        success: false,
        error: "Datos incompletos del DNI",
        message: "No se pudieron obtener todos los datos necesarios de RENIEC",
      });
    }

    // Normalizar los nombres de campos según diferentes formatos posibles de la API
    const normalizedData = {
      numero: data.document_number || data.numero || data.dni || dni,
      nombres: data.first_name || data.nombres || data.nombre || "",
      apellidoPaterno: data.first_last_name || data.apellidoPaterno || data.apellido_paterno || "",
      apellidoMaterno: data.second_last_name || data.apellidoMaterno || data.apellido_materno || "",
      codVerifica: data.codVerifica || data.cod_verifica || data.codigo_verificacion,
      fechaNacimiento: data.fechaNacimiento || data.fecha_nacimiento || data.birth_date || data.fecha_nac || data.nacimiento || data.birthdate,
      sexo: data.sexo || data.genero || data.gender || data.sex,
      estadoCivil: data.estadoCivil || data.estado_civil || data.marital_status || data.estado || data.maritalStatus,
      direccion: data.direccion || data.direccion_completa || data.address || data.domicilio || data.direccion_actual || data.residence_address || null,
      ubigeo: data.ubigeo || data.codigo_ubigeo || data.ubigeo_code || data.ubigeoCode || null,
      distrito: data.distrito || data.distrito_nombre || data.district || data.district_name || data.districtName || null,
      provincia: data.provincia || data.provincia_nombre || data.province || data.province_name || data.provinceName || null,
      departamento: data.departamento || data.departamento_nombre || data.department || data.department_name || data.departmentName || data.region || null,
      foto: data.foto || data.photo_url || data.foto_url || data.photo || data.imagen || data.foto_dni || data.image_url || data.photoUrl || null,
    };

    return res.status(200).json({
      success: true,
      data: normalizedData,
    });
  } catch (error) {
    console.error("Error en API de RENIEC:", error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Error desconocido",
      message: "Error al conectar con el servicio de RENIEC",
    });
  }
}

